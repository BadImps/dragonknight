# Dragonknight logo & icon exports

Final icon packages built from the two selected AI-generated concepts.
Source art is in `preview/logo-concepts/` (Perchance free AI image generator);
everything here is produced by `python tools/export-icons.py`.

## Selected concepts

| Concept | Source art | Store icon |
|---|---|---|
| 03 Chibi Storybook | `ai-3-chibi-1.jpg` | 512 x 512 PNG, 268 KB |
| 04 Minimal Monogram | `ai-4-monogram-4.png` | 512 x 512 PNG, 175 KB |

Other AI renders are kept as 512 px store-icon alternates in `alternates/`.

## Package contents (`03-chibi-storybook/`, `04-minimal-monogram/`)

- `play-store-icon-512.png` - Play Store listing icon, 512 x 512, under 1 MB.
- `adaptive/` - 432 x 432 (108 dp @ xxxhdpi) Android adaptive layers:
  `ic_launcher_foreground.png` (transparent), `ic_launcher_background.png`
  (opaque), `ic_launcher_monochrome.png` (white-alpha silhouette for themed
  icons) and `ic_launcher.xml` for `mipmap-anydpi-v26/`.
- `mipmap/ic_launcher_<density>.png` - mdpi 48, hdpi 72, xhdpi 96, xxhdpi 144,
  xxxhdpi 192 px.
- `mipmaps/ic_launcher_<size>.png` - the same sizes named by pixel dimension.
- `web/` - `icon.svg` (512 x 512 vector wrapper with embedded PNG),
  `icon.webp`, `favicon.ico`, `favicon-16.png`, `favicon-32.png`,
  `apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`,
  `site.webmanifest`.
- `press/icon-1024.png` - 1024 px press/store raster.
- `preview.png` - contact sheet showing the store icon, mipmaps, adaptive
  masks, polished layers and themed-tint previews.

## How the layers are derived

- **Chibi:** the white page corners baked into the AI render are trimmed, then
  a cubic polynomial fit of the background gradient produces the silhouette
  used for the monochrome layer. The adaptive background is a heavily blurred
  sample of the art; the foreground sits in the central 300 px.
- **Monogram:** the gold mark is keyed from the dark backdrop by luminance for
  the foreground and monochrome layers; the background is the art's edge tone.

## Rebuild

```
python tools/export-icons.py
```
