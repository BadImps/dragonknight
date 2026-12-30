# Dragonknight mobile graphics

Choose Graphics under Options or in the pause menu. The choice is saved locally for the device. The additional glow, boss focus and reflection switches in Options can disable a feature even when the preset supports it.

| Preset | Sun shadow map | Lake wave components | Screen effects |
| --- | --- | --- | --- |
| Automatic | Based on device | Based on device | Starts at Medium on lower-end devices and High elsewhere |
| Low | 512 | 1 | Direct rendering |
| Medium | 1024 | 2 | Regional grading and highlight curve |
| High | 1024 | 4 | Adds highlight glow and WebGL 2 boss intro focus |
| Ultra | 2048 | 6 | Adds a nearby lake reflection at up to 10 updates per second |

The adaptive frame budget can reduce quality below the selected ceiling. The Capital canals use surface shading on the original city geometry. Only campaign lakes displace their vertices. Lava skips the reflection pass. The reflection camera renders a small view of nearby scenery and can miss content culled from the main camera.

## Art and maintenance

- The five existing Blender equipment collections retain their original models, rig anchors and hidden helmets. The renderer adds surface detail and high-tier weapon glow. Cape materials are separated from rigid pieces before animation.
- Campaign terrain receives contact shading when each map is assembled. Run `python tools/bake-capital-light.py` with NumPy and Pillow after changing the Capital layout. The resulting `3d/ui/capital-light.png` approximates sky occlusion and bounced wall light from building footprints. It does not simulate dynamic indirect illumination.
- Combat uses a shared pool of 256 GPU sparks and ten fading impact marks. Reduced motion suppresses new bursts and intro focus. Solo critical hits use weapon-specific pauses. Multiplayer combat timing remains server-controlled.

## Device checks before release

1. Start in Highland on Automatic. Walk to the eastern lake, rotate the view, and compare Low, High and Ultra. Look for shoreline gaps, missing terrain, black water and abrupt frame spikes. Repeat in Forge and WinterFell.
2. Visit the Eastern Royal Capital, inspect canal lighting, then return to the menu. Repeat five times while monitoring memory and frame times. Compare against the previous build on the same device.
3. Check all five loadouts in the Armory and in motion. Verify the cape moves independently, enchanted weapons remain readable, and rigid armor stays still during idle animations.
4. Fight through a busy wave, an ultimate and a boss introduction in portrait and landscape. Test reduced motion and the three effects switches, including after a restart. Verify HUD text stays sharp.
5. Repeat a 20-minute combat route on a low-end and a high-end Android device. Record thermal status, memory, frame times and battery consumption before and after. Check for sustained slowdown, memory growth, WebView restarts and context loss.
