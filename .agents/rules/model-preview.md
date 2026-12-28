---
description: Always launch an interactive HTML preview after model, animation, or attack changes
---

# Dragonknight Model & Animation Preview Rule

Whenever modifying a 3D model, rig, skin, animation clip, or attack animation in `D:\Projects\dragonknight`:

1. **Create or update a local HTML preview** inside `D:\Projects\dragonknight\3d\` (using the local `lib/three.min.js`, `lib/GLTFLoader.js`, and `toon.js`, matching the game's **cel-shaded / toon art style** via `Toon.applyToObject`, `Toon.addOutlines`, and `MeshToonMaterial`, plus the model's exact skin/tint/emissive setup from `3d/game.js`).
2. **Include interactive controls** to preview all relevant animations/attacks (e.g., idle/fly/walk/run/attack/hit/death), play/pause, playback speed, and drag-to-orbit / zoom camera.
3. **Launch/open the HTML preview** (start a local HTTP server if not already running and open the URL in the browser or delegate opening it to the browser subagent so the user can visually verify the change).
4. Treat temporary `preview-*.html` files as **preview-only** — do not include them in publish commits unless the user explicitly asks to keep them.
