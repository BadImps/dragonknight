param([int]$Samples=20,[int]$Interval=30)
$ErrorActionPreference='Stop'
if ((adb get-state 2>$null) -ne 'device') { throw 'Connect one authorized Android device.' }
$package='com.dragonknight.offline.preview'
if (!(adb shell pidof $package)) { throw 'Open Dragonknight Preview first.' }
for ($i=0; $i -lt $Samples; $i++) {
    $battery=adb shell dumpsys battery
    $thermal=adb shell dumpsys thermalservice
    $memory=adb shell dumpsys meminfo $package
    [pscustomobject]@{
        Time=(Get-Date).ToString('o')
        AppPssKiB=([regex]::Match("$memory",'TOTAL PSS:\s+(\d+)')).Groups[1].Value
        BatteryPercent=([regex]::Match("$battery",'level:\s+(\d+)')).Groups[1].Value
        BatteryTenthsC=([regex]::Match("$battery",'temperature:\s+(\d+)')).Groups[1].Value
        ThermalStatus=([regex]::Match("$thermal",'Thermal Status:\s+(\d+)')).Groups[1].Value
        Powered=($battery -match 'powered: true').Count -gt 0
    }
    if ($i+1 -lt $Samples) { Start-Sleep -Seconds $Interval }
}
