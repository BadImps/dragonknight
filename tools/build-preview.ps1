$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$sdk = Join-Path $env:ANDROID_HOME 'build-tools/36.0.0'
Push-Location "$root/android"
try {
    & ./gradlew.bat -Ppreview assembleRelease --console=plain
    if ($LASTEXITCODE) { throw 'Preview build failed' }
    $apk = (Get-Item 'build/preview/outputs/apk/release/dragonknight-android-release.apk').FullName
    $destination = "$root/Dragonknight-Preview.apk"
    function Signer($path) {
        $report = & "$sdk/apksigner.bat" verify --verbose --print-certs $path
        if ($LASTEXITCODE -or !($report -match 'Verified using v2 scheme .*: true')) { throw 'Invalid APK signature' }
        $identity = $report -match '^Signer #1 certificate SHA-256 digest:'
        if (!$identity) { throw 'Missing certificate' }
        return $identity
    }
    $identity = Signer $apk
    if ((Test-Path $destination) -and (Signer $destination) -ne $identity) { throw 'Preview signing key changed' }
    $package = & "$sdk/aapt.exe" dump badging $apk | Select-Object -First 1
    if ($package -notmatch "name='com.dragonknight.offline.preview'") { throw 'Unexpected package ID' }
    if ((Get-Item $apk).Length -gt 25000000) { throw 'Preview exceeds remote file limit' }
    $zip = [IO.Compression.ZipFile]::OpenRead($apk)
    try {
        $entries = @($zip.Entries | Where-Object FullName -like 'assets/*')
        if ($entries.FullName -match '^assets/3d/models/(legacy/|[^/]+\.glb$)') { throw 'Backup models included' }
        $expected = @(Get-ChildItem "$root/3d" -Recurse -File | Where-Object {
            $_.FullName -notmatch '\\3d\\models\\(legacy\\|[^\\]+\.glb$)'
        }) + @(Get-Item "$root/mobile.html","$root/character-select.html")
        foreach ($file in $expected) {
            $key = 'assets/' + $file.FullName.Substring($root.Length+1).Replace('\','/')
            $entry = $zip.GetEntry($key)
            if (!$entry) { throw "Missing $key" }
            $stream = $entry.Open()
            try {
                if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash $file.FullName).Hash) { throw "Stale $key" }
            } finally { $stream.Dispose() }
        }
    } finally { $zip.Dispose() }
    Copy-Item $apk "$destination.tmp"
    Move-Item "$destination.tmp" $destination -Force
    "$package · $($expected.Count) assets verified"
    Get-FileHash $destination | Select-Object -ExpandProperty Hash
} finally { Pop-Location }
