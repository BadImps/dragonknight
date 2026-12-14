# Character selection — current game-connected version

The current `character-select.html` follows the game menu's theme and format.
It reuses the menu's purple radial backdrop, centred rounded card, Georgia
display title, gold eyebrow, muted copy and red/gold buttons, with the stage and
roster stacked inside that card. Realm controls/names, all faction
labels/emblems, create/delete controls/dialogs, and the vector character drawing
have been removed. The previous Cinzel/Inter font payload was dropped in favour
of the menu's own Georgia/Trebuchet stacks.
Five roster entries display actual animated KayKit GLBs via
`3d/character-preview.js`, the vendored Three.js libraries and `3d/toon.js`.
The card frame (root padding, 540px max width, 34px/30px card padding, 18px
radius, and the 12px/24px-20px phone variant) is identical to the game homepage
in `3d/ui/menu.css`; a viewport-height cap keeps the longer roster on-screen.
The Back button returns to the previous page with a real `history.back()`, and
falls back to `mobile.html` when the page was opened without prior history.

Enter World now navigates to `mobile.html?launch=1&loadout=…&map=…`. The wrapper
forwards only those launch fields; the game validates known maps/loadouts,
waits for asset loading, starts wave 1, and suppresses the old menu even when
its module initializes late. Normal/invalid requests keep the original menu.
Previous standalone custom-character storage is left untouched, not reused.

## Current verification
- RED: revised selector tests failed on the unwanted controls/factions.
  Launch tests failed before the launch handler/parser existed. The menu-theme
  test failed against the previous gold-trim/embedded-font design.
- GREEN: `node --test tests/*.test.cjs`: **18 passed**, 0 failed. This covers
  fixed fantasy roster/model files, removed controls and vector hero, menu-theme
  tokens and card structure, Back navigation and the shared homepage dimensions,
  local-only scripts, Enter World launch wiring, saved New Game choices, launch
  validation and the character animation suite.
- Live preview: the earlier model checks covered five model loads, toon
  surfaces, advancing idle animations, missing-file error/retry, and
  latest-selection-wins during rapid switching; `character-preview.js` was not
  changed by the restyle.
- Current menu-theme browser checks (8 passed): AddOns toggles mist and
  particles, Shop is honestly non-commercial, Menu opens, Quit confirms,
  session overlay inerts the page and restores focus, and the page has no
  document overflow at the active viewport. Console showed no errors.
- Responsive iframe checks: 320×568, 360×640, 390×844, 844×390 and 1440×900.
  All fit the device viewport without page scrolling: the card never overflows,
  the stage keeps at least 100px, and the roster alone scrolls when space is
  tight (for example 320×568 and landscape). Safe-area padding uses `env()`.
  Page chrome scales with viewport height; on short screens the eyebrow, hero
  title and hint are dropped so the model keeps its stage.
- Dimension match measured at 390×844: homepage card `x=12, w=366, padding
  24px 20px, radius 18px`; selector card `x=12, w=366, padding 24px 20px,
  radius 18px` with both roots using `12px` padding. The selector additionally
  caps height at `100dvh - 24px` because its roster is longer.
- Desktop width fix: the mobile preview shows the welcome page inside a 390px
  phone frame, so a directly opened selector was 540px wide and looked wider.
  `character-select.html` now draws the same `390px × min(844px,94vh)` frame
  (26px radius, 8px ring, shadow) on `min-width:700px` screens, with the phone's
  `12px` root and `24px 20px` card padding. Measured in the browser: both cards
  are `366px` wide with identical padding and root padding.
- Back navigation checked end to end: `/3d/` → New Game → Select A Character →
  `/character-select.html` → Back returned to `/3d/` with the menu visible.
  Direct-open fallback targets `mobile.html`.
- All five loadout/map combinations launched actual wave-1 matches with the
  expected model/weapon/map, `state.screen === 'play'`, and the old menu hidden.
  Actual Enter World handler verified again after the restyle (Vexmourn →
  `scout` / `winterfell` → running game). After the archer/mage replacement,
  Vexmourn launches `scout` as the crossbow archer and Zephyrax launches
  `sentinel` as the staff mage; see `docs/archer-mage-verification.md`.
- Invalid launch values returned to the menu. The gameplay browser suite
  passed **148 assertions** with the two extra playable appearances.
- Requires HTTP and the project's local assets. No physical-device FPS or
  long-session memory/performance guarantee is claimed. Displayed roster levels
  remain sample labels; game progression still begins at level 1.

Self-review: accuracy 4/5 (browser and automated evidence, not every browser);
completeness 4/5 (menu theme/format applied while retaining all page functions;
demo level labels are not persistent game progression); clarity 4/5 (launch
contract documented; legacy standalone notes below are historical);
actionability 5/5 (open the served selector and enter); conciseness 4/5
(23 KB file now shares the menu's system fonts). Overall 4.2/5.

## Prior standalone prototype — historical evidence

Deliverable: `character-select.html` (about 76 KB). Open directly; no server,
external images, scripts, stylesheets or font requests are required. Original
vector art and Google Fonts alphabet/digit subsets are embedded. Font copyright
notices and SIL OFL 1.1 are included in the HTML. Other glyphs use local fallbacks.

The user explicitly chose a standalone showcase, not integration with
Dragonknight. Enter World is labelled as a local preview. Shop does not accept
payments; AddOns controls mist/particles; Quit ends the local session.

## Test evidence
- RED: `node --test tests/character-select.test.cjs`: 3 tests failed because the
  requested standalone page/domain did not exist.
- GREEN: same command: 4 tests passed, 0 failed. Tests cover five sample classes,
  custom hero validation, inline dependencies and embedded-font SHA-256 integrity.
- Inline JavaScript parsed successfully using `vm.Script`.
- Browser pointer/form checks: selected Tharok, created Testwarden (level 42
  Night Elf Mage), reloaded and verified persistence, confirmed deletion and
  verified five remaining characters. Only test-created data was removed.
- 17 live browser assertions passed: unique class artwork, selection, preview
  and focus return, AddOns, realm switching, shop/menu content, delete/quit
  confirmation, saved characters surviving quit, empty roster and no overflow.
- Responsive iframe viewports: 320×568, 390×844, 768×1024 and 1440×900. All had
  no document overflow, visible footer buttons, and art above the Enter button.
  Inspected rendered desktop and portrait screenshots.
- Direct `file:///D:/Projects/dragonknight/character-select.html` smoke check:
  five heroes, Cinzel and Inter both loaded, zero external resource requests.
- Reduced motion, native modal dialogs, explicit labels, focus rings and
  session fallback when browser storage is denied are implemented.
- Mechanical design check identified small text; functional UI text was raised
  to at least 11 px. Requested glowing fantasy effects and Inter were retained.

No full coverage percentage, cross-browser certification or physical-device
performance result is claimed. Storage persistence on `file:` URLs depends on
the browser; failure falls back to the current session. Local game files were
not modified for this standalone UI.

## Self-review
Accuracy 4/5: runtime and direct-file checks passed; not tested in every browser.
Completeness 4/5: requested features implemented; artwork is stylised vector,
not high-detail 3D models. Clarity 4/5: local-prototype limits are visible;
packed font payloads need their offset metadata to remain intact.
Actionability 5/5: one HTML file opens directly, with no installation.
Conciseness 4/5: everything is inline, but font payloads dominate file length.
Overall 4.2/5. Follow-up: real-phone/browser testing and optionally richer
character illustrations. Artistic quality still needs the user's judgement.
