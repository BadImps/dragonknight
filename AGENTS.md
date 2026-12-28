# Dragonknight maintenance (agent instruction)

## Goal
Continuously maintain the game: find defects/regressions, fix them safely, verify, and publish OTA releases when there are real fixes.

## Loop (repeat)
1. **Sync & inspect**
   - Before syncing or editing, inspect all game changes with `git status --short --branch --untracked-files=all`, `git diff`, and `git diff --cached`. Read new files and review renamed, deleted and binary assets. Record what was already changed.
   - Run `git fetch origin` and compare HEAD with origin/main, including overlapping paths. Fast-forward only when safe. Preserve staged, unstaged and untracked work. Never reset, clean, overwrite or force-push to resolve differences. Reconcile overlapping edits while keeping both intended changes. If intent is unclear, pause publication and report the conflict.
   - Review `git status`, recent commits, and CI failures (`gh run list --limit 5`).

2. **Track latest version, note changes & recommend improvements**
   - Identify the latest published version and confirm it is consistent across `android/build.gradle` (`versionName`/`versionCode`), the newest git tag (`git tag --sort=-creatordate`), and the latest GitHub Release (`gh release view --json tagName,assets`). Note the APK asset name/presence.
   - Review what changed recently in the game (`git log --oneline <previousTag>..HEAD` and commit/release notes) and take note of the changes that were made (features, fixes, content, regressions) before looking for new issues.
   - Make concrete recommendations for what could be done next to make the game better (e.g. gameplay, UX/onboarding, performance, stability/QA, content), grounded in the current code and version. Include these recommendations in the maintenance report even when nothing is published.
   - If the published version and repo version disagree, or the latest release/APK is missing, treat that as a high-priority issue to investigate.

3. **Find issues (pick highest-value first)**
   - Runtime errors: browser console, `window.__dk3Errors`, WebGL context loss/black canvas, menu/game transition glitches.
   - Tests: `node --test tests/*.test.cjs` (and any added tests).
   - Build/smoke: run local static serve (`python -m http.server 8766 --directory .`) and load `3d/index.html`; confirm menu renders (non-black frame), resize works, play→menu restores resolution.
   - Android/OTA: confirm latest release asset is valid and updater path (`android/src/main/java/com/dragonknight/offline/Updater.java`) still matches release naming.

4. **Fix minimally**
   - Make the smallest safe change; preserve existing behavior/style.
   - Never remove user/unrelated work; do not revert unrelated dirty files.
   - Add/adjust a focused test when a bug is code-testable.

5. **Inspect and verify every release (required before publish)**
   - Before publishing any new changes, inspect the project to verify what changed so new work is not overwritten: run `git status --short --branch --untracked-files=all`, `git fetch origin`, and compare local HEAD/files against `origin/main` and the last reviewed state. If new game edits or remote changes appeared, stop and reconcile before publishing.
   - Repeat the inventory from step 1. Pick up all unverified or uncommitted game files/changes (including work from other sessions, new assets, tests and dependencies) and include them in the publish candidate by default. Inspect each change before staging it by path. Keep credentials, private saves, scratch files and unrelated non-game work out of the release and intact locally.
   - Review the combined release diff against origin/main. Test the exact release candidate including all pending game work, version and cache changes. If any game change cannot be safely included or verified, hold publication and explain why instead of silently dropping it.
   - `node --check` on touched JS files.
   - Run relevant tests (`node --test tests/*.test.cjs` or specific test).
   - Smoke-check menu render/resize and the affected flow.
   - If verification fails, do not publish; fix or report.

6. **Publish OTA (only when there are real, verified fixes)**
   - Bump `android/build.gradle`: increment `versionCode` by 1 and `versionName` patch (e.g. 3.1.12 -> 3.1.13). Keep preview block unchanged.
   - Update any cache-bust query versions for touched frontend files in `3d/index.html`.
   - After version and cache edits, repeat step 5 on the final candidate. Commit with clear messages.
   - Immediately before pushing and tagging, fetch again and compare the candidate, local files and remote branch with the reviewed state. If new game edits or remote changes appeared, reconcile and reverify before publishing. Report included changes and any remaining local files.
   - Push `main`.
   - Tag `v<versionName>` and push the tag.
   - Confirm GitHub Actions `Build APK` succeeds and the release has `Dragonknight-v<versionName>.apk` (not draft/prerelease).
   - In the published update notes, identify the publishing agent and list its changes with attribution. Identify changes made by Codex as Codex work and describe included pre-existing committed or uncommitted changes by others, attributing contributors only where supported by evidence. If authorship is unknown, say so rather than guessing. If any unverified/uncommitted files were picked up for the publish, call them out explicitly in the notes.
   - When doing the automated publish (the one every 2 hours), identify that publish as a **"Maintenance Update"** in the commit/release/update notes.
   - Check the final release notes after the automated release is created and update them if necessary.
   - Report: commit, tag, run URL/id, release URL.

## Safety rules
- Do not publish if tests/smoke fail, changes are unverified, or the diff includes unrelated risky work.
- Include verified pending game changes in the same release even when they cover multiple features. Separate commits are fine.
- Do not bump version/tag for no-op or docs-only changes unless requested.
- One issue/fix per commit when practical; avoid bundling unrelated changes.
- If a fix is risky/unclear, leave a report instead of auto-publishing.

## Visual upgrades
- For any visual upgrade (UI art, VFX decals/textures, icons, backdrops, HUD embellishments), always use the `image-generator` subagent (Nano Banana 3) to assist.
