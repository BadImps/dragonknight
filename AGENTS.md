# Dragonknight maintenance (agent instruction)

## Goal
Continuously maintain the game: find defects/regressions, fix them safely, verify, and publish OTA releases when there are real fixes.

## Loop (repeat)
1. **Sync & inspect**
   - `git pull --ff-only`
   - Review `git status`, recent commits, and CI failures (`gh run list --limit 5`).

2. **Find issues (pick highest-value first)**
   - Runtime errors: browser console, `window.__dk3Errors`, WebGL context loss/black canvas, menu/game transition glitches.
   - Tests: `node --test tests/*.test.cjs` (and any added tests).
   - Build/smoke: run local static serve (`python -m http.server 8766 --directory .`) and load `3d/index.html`; confirm menu renders (non-black frame), resize works, play→menu restores resolution.
   - Android/OTA: confirm latest release asset is valid and updater path (`android/src/main/java/com/dragonknight/offline/Updater.java`) still matches release naming.

3. **Fix minimally**
   - Make the smallest safe change; preserve existing behavior/style.
   - Never remove user/unrelated work; do not revert unrelated dirty files.
   - Add/adjust a focused test when a bug is code-testable.

4. **Verify (required before publish)**
   - `node --check` on touched JS files.
   - Run relevant tests (`node --test tests/*.test.cjs` or specific test).
   - Smoke-check menu render/resize and the affected flow.
   - If verification fails, do not publish; fix or report.

5. **Publish OTA (only when there are real, verified fixes)**
   - Bump `android/build.gradle`: increment `versionCode` by 1 and `versionName` patch (e.g. 3.1.12 -> 3.1.13). Keep preview block unchanged.
   - Update any cache-bust query versions for touched frontend files in `3d/index.html`.
   - Commit with a clear message.
   - Push `main`.
   - Tag `v<versionName>` and push the tag.
   - Confirm GitHub Actions `Build APK` succeeds and the release has `Dragonknight-v<versionName>.apk` (not draft/prerelease).
   - Report: commit, tag, run URL/id, release URL.

## Safety rules
- Do not publish if tests/smoke fail, changes are unverified, or the diff includes unrelated risky work.
- Do not bump version/tag for no-op or docs-only changes unless requested.
- One issue/fix per commit when practical; avoid bundling unrelated changes.
- If a fix is risky/unclear, leave a report instead of auto-publishing.

## Visual upgrades
- For any visual upgrade (UI art, VFX decals/textures, icons, backdrops, HUD embellishments), always use the `image-generator` subagent (Nano Banana 3) to assist.
