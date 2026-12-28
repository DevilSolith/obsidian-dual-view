# Dual View

[简体中文](./README.zh-CN.md) · [Community directory](https://community.obsidian.md/plugins/dual-view) · [MIT](./LICENSE)

Edit Markdown and review the rendered note in one Obsidian tab. Both panes follow the same file. Choose a side-by-side or stacked layout.

**macOS only. Requires Obsidian 1.15.1 or later.**

## Installation

Open **Settings → Community plugins → Browse**, search for **Dual View**, then select **Install** and **Enable**.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/DevilSolith/obsidian-dual-view/releases/latest). Place all three files in `.obsidian/plugins/dual-view/` in the vault. Reload Obsidian and enable Dual View. Keep `data.json` when updating.

## Navigation

Scroll either pane to keep the corresponding passage in view. Hold **Option** while scrolling to compare different passages. Normal scrolling resumes synchronization.

![Scroll the editor down and the preview up to follow the same passage.](./demos/scroll-en.gif)

Click a preview block to highlight its source line. The highlight persists until the next preview click or an edit in the source pane. Double-click text to position the cursor at the corresponding character. Ambiguous matches fall back to the start of the line.

![Click a preview block to highlight its source line.](./demos/locate-en.gif)

Move the cursor in the editor to highlight the corresponding preview block. The preview also marks matching text in that block when the editor selects a search result. Enable **Link text selections** to select matching source text from the preview. This requires a unique match within one block.

## Editing

- **Tasks.** Toggle standard Markdown tasks in the preview. Each change updates a single character in the editor and supports undo. Custom task states, embedded notes, and ambiguous locations are excluded.
- **Properties.** Edit YAML or use the native Properties panel. Both views reflect the change. Set **Settings → Editor → Properties in document** to **Visible** to display the panel.
- **Images.** Click a standalone image to expand it, double-click to locate its source, or hold **Option** and drag horizontally to adjust its Markdown width. Press **Escape** to cancel a drag. The image file remains unchanged.

![Edit a numeric field in YAML and a checkbox in the Properties panel.](./demos/properties-en.gif)

## Layout and preferences

Select **Edit**, **Split**, or **Preview** in the note header. Drag the divider to resize the panes. Double-click it to restore a 50/50 split. A focused divider also accepts arrow keys and **Enter**.

In **Settings → Dual View**, configure the layout, editor share, preview typography, and refresh delay. Side-by-side panes collapse to the editor below 800 px by default. Widening the tab restores the split. A manual selection takes precedence. Stacked layouts remain split.

Use the command palette or **Settings → Hotkeys** to swap panes, change orientation, toggle split view, pause synchronization, or enable focus mode and typewriter scrolling. The interface follows the Obsidian language setting and supports English, Simplified Chinese, and Traditional Chinese.

### Note-specific settings

Enable **Read layout from properties** to apply these optional properties when opening a note. Dual View never adds them automatically.

```yaml
---
dual-view: split
dual-view-ratio: 40
dual-view-sync: true
---
```

| Property | Accepted values |
| --- | --- |
| `dual-view` | `edit`, `split`, or `preview` |
| `dual-view-ratio` | Editor share from 20 to 80 percent |
| `dual-view-sync` | `true` or `false` |

Excluded folders open in the editor. For other notes, explicit properties take precedence over remembered layouts and defaults.

## Privacy and compatibility

Dual View runs locally, requires no account or payment, and collects no analytics. It makes no network requests of its own. Preferences are stored in the vault. Tab state is stored locally. **Remember each note** is off by default. Enabling it stores up to 300 note paths, layouts, and scroll positions on the device. Disabling it clears those records.

Dual View uses the native editor and renderer. Themes and plugins that alter their structure may affect layout or source mapping. Embedded and generated content may not have a corresponding source line. The demos use sample notes with captions and a simulated pointer.

## Build and test

Use Node.js 24, pnpm 10.27.0, Chrome, a POSIX shell, and `zip`. Set `CHROME_PATH` if Chrome is installed in a nonstandard location.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
pnpm test
pnpm run package
```

The build writes `main.js` to the repository root. Obsidian supplies CodeMirror at runtime. Packaging produces `dist/dual-view.zip` and `dist/dual-view-source.zip`. The [build workflow](./.github/workflows/build.yml) verifies both archives on macOS and generates provenance attestations for tagged release assets.

## License

[MIT](./LICENSE) · Copyright © 2026 Devil
