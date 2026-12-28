---
trigger: always_on
description: Mandatory pre-publish inspection rule for Dragonknight to prevent overwriting concurrent changes and to verify & include all uncommitted project files.
---

# Pre-Publish Inspection & Verification Rule (Dragonknight)

Before publishing any new release in `D:\Projects\dragonknight` (and before bumping versions, committing, tagging, or pushing), **always** run this inspection checklist first:

## 1. Inspect Project & Remote State (Prevent Overwrites)
1. Run `git fetch origin --tags`, `git status -sb`, `git log --oneline -5`, and `git tag --sort=-creatordate`.
2. Verify whether `origin/main` has newer commits or tags added since the last turn (e.g., by the user or another editor/agent).
   - If `origin/main` is ahead, inspect those commits and integrate cleanly (`git pull --rebase` or merge) — **never** overwrite or force-push.
3. Check `android/build.gradle` (`versionCode` and `versionName`) and the latest git tag so the next release version increments strictly above both.

## 2. Discover, Verify, and Include Uncommitted / Untracked Files
1. Run `git status --short` and `git diff --stat` to list **every** modified and untracked file in the repository.
2. Keep standing local exclusions out of commits unless the user explicitly asks for them:
   - `AGENTS.md`
   - `_fix_lodge.js`
   - `_fix_lodge2.js`
3. For **all other uncommitted or untracked project files** (including files edited externally between turns):
   - Inspect their diffs/contents to confirm they are intentional and have no regressions (encoding glitches, missing `<script>`/`<link>` tags, stale `?v=` cache-busters, or leaked DOM nodes).
   - Run `node --check` on every modified or newly added `.js` file.
   - Check brace balance on every modified `.css` file.
   - Run `node --test --test-isolation=none tests/*.test.cjs` (and `server/test/*.test.cjs` whenever server/co-op/hub files changed).
   - **Pick up and include all verified uncommitted/untracked project files** in the release commit, and mention them in the commit message and release summary.

## 3. Publish & Verify Release
1. Bump `versionCode` (+1) and `versionName` in `android/build.gradle`.
2. Stage all verified files (excluding the standing exclusions above), commit with a clear summary, create annotated tag `vX.Y.Z`, and push `origin main vX.Y.Z`.
   - **Always state** in the commit message, release/update notes, and final reply that **the publish was done by Antigravity**.
   - **Always explicitly note** any uncommitted/untracked files included in the publish that were **not made by Antigravity** (list them in the update notes and final summary).
3. Verify GitHub Actions `Build APK` status and report the release APK link, byte size, and SHA-256 digest.
