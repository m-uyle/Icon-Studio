# Icon Studio

Parametric grid tooling, SVG optimization, batch renaming, and production QA for SVG icons. Runs entirely in the browser.

![Icon Studio SVG Optimizer workspace](./docs/preview-optimize.jpg)

![Icon Studio Canvas workspace](./docs/preview-canvas.jpg)

## Features

### Parametric Grids & Keylines

- **Presets**: Standard 24×24, Apple SF, Compact 16, Medium 32, Large 48, Spot 4:3, Squircle 64, macOS 512.
- **Geometry controls**: canvas dimensions (16–512px), safe margin padding, corner radius, and aspect ratios (1:1, 4:3, 16:9).
- **13 guide overlays**: pixel grid, outer/inner safe zones, center crosshairs, diagonals, rule of thirds, geometric keylines (circle, square, horizontal/vertical rectangles), and golden ratio lines.

### SVG Optimizer

- **3-stage pipeline**: pre-sanitization (strips unsafe content, external URLs, and cyclic `<use>` references), lazy-loaded **SVGO v4** optimization, and post-processing (gradient/pattern deduplication, unused `<defs>` pruning, transform baking, `currentColor`, and accessibility attributes).
- **Presets & precision**: `Safe`, `Balanced`, and `Max` presets with decimal precision (`0–4`), multipass toggle, and rule sections (`Color Engine`, `Geometry`, `Structure & CSS`, `Cleanup & Security`).
- **Split code editor**: side-by-side `Source` (editable, with `Find` regex replace) and `Optimized` views with Prism.js syntax highlighting and synchronized collapse.
- **Visual inspection modes**: `Outline` (vector wireframe + W3C F.6.5 Bezier handles with scale-invariant strokes and transform inheritance), `Sizes` (16–64px matrix), `Bounds`, and pixel `Diff` with selectable resolution (`16px`–`256px`), match percentage, and pixelated hold-to-peek (`eye`) comparison.
- **Smart background & zoom**: `BG: Auto` picks dark or grid backdrops from icon luminance, plus manual `Grid`/`White`/`Dark`/`Black`/`Gray`/`Custom` options and synchronized `Vector`/pixel pan & zoom (`100%` / `Fit`).
- **Metrics & batch actions**: one-line readout showing raw & gzip byte savings, `Elements` (DOM tags), `Nodes` (anchor points), and `Paths`; the sticky action button adapts to Assets selection (`Optimize`, `Optimize Selected`, `Optimize All`).

### Vector QA & Inspection

- **Subpixel linter**: parses SVG path coordinates to detect and highlight nodes not snapped to the integer pixel grid.
- **Safe margin check**: detects geometry that bleeds outside boundary margins.
- **Optical balance**: calculates the visual center of mass and measures displacement against the geometric center.
- **Canvas overlays**: toggleable visual indicators for off-grid points, safe margin bounds, visual bounding box, and balance crosshairs.

### Testing Matrix

- **Size scale**: previews icons across 16px to 48px to verify stroke clarity and visual weight at small sizes.
- **Pixel Loupe**: integer magnification lens to inspect rasterized pixels and anti-aliasing.
- **Silhouette blur**: simulates peripheral vision and low-contrast conditions to test shape recognition.
- **UI surfaces**: previews on light, dark, accent, glass, and disabled surfaces, plus mock UI components (buttons, input fields, navigation tabs).

### Batch Rename

- **Pipeline**: ordered renaming workflow (`Cleanup → Find & Replace → Case → Prefix & Suffix → Counter`) operating on base filenames without `.svg`.
- **Cleanup rules**: strip Figma path prefixes, size tokens, export junk suffixes, and extra whitespace.
- **Find & Replace**: literal or regex matching with case-sensitivity toggle and ReDoS safeguards.
- **Case & numbering**: convert between naming conventions (such as `kebab-case`), add prefixes/suffixes, and append zero-padded counters.
- **Live preview & safety**: instant before/after filename preview with duplicate detection and one-click conflict resolution.

### Batch Queue & Comparison

- **Import**: drag-and-drop multiple SVG files or paste raw SVG code directly from clipboard (`Ctrl+V`).
- **Side-by-side comparison**: auto-fitting grid with synchronized display modes (1:1 pixel size or fitted to safe area).
- **Transforms**: rotate 90°, flip horizontally, or auto-fit paths into safe boundaries.

### Export

- **Formats**: clean optimized SVG, React JSX component, and Android Vector XML.
- **Batch packaging**: downloads selected icons as a ZIP archive with sanitized filenames and an auto-generated TypeScript barrel export (`index.ts`).

## Shortcuts

| Shortcut               | Action                          |
| ---------------------- | ------------------------------- |
| `Space + Drag`         | Pan canvas                      |
| `[` / `]`              | Previous / next icon in queue   |
| `Delete` / `Backspace` | Remove active icon              |
| `Ctrl+V` / `Cmd+V`     | Paste SVG from clipboard        |
| `Escape`               | Close Matrix / return to Canvas |

---

[MIT License](./LICENSE) | [Third-Party Notices](./THIRD-PARTY-NOTICES.md)
