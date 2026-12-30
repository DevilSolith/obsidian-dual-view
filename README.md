# Dual View

[简体中文](./README.zh-CN.md) · [Community directory](https://community.obsidian.md/plugins/dual-view) · [MIT](./LICENSE)

Edit Markdown and review the rendered note in one Obsidian tab. Both panes follow the same file. Choose a side-by-side or stacked layout.

**Obsidian Desktop 1.15.1 or later** · macOS, Windows, and Linux

Hands-on testing on physical hardware has been limited to macOS. The automated checks target all three desktop systems. Windows and Linux still need validation in the Obsidian desktop app.

## Installation

Open **Settings → Community plugins → Browse**, search for **Dual View**, then select **Install** and **Enable**.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/DevilSolith/obsidian-dual-view/releases/latest). Place all three files in `.obsidian/plugins/dual-view/` in the vault. Reload Obsidian and enable Dual View. Keep `data.json` when updating.

## Navigation

Scroll either pane to keep the corresponding passage in view. Hold **Option** on macOS or **Alt** on Windows and Linux while scrolling to compare different passages. Normal scrolling resumes synchronization.

Turn on **Follow the editor only** under **Settings → Dual View** to read ahead in the preview without moving the editor. Run **Show cursor position in preview** from the command palette to return to the line you're editing, even when scrolling sync is off.

![Scroll the editor down and the preview up to follow the same passage.](./demos/scroll-en.gif)

Click a preview block to highlight its source line. The highlight persists until the next preview click or an edit in the source pane. Double-click text to position the cursor at the corresponding character. Ambiguous matches fall back to the start of the line.

![Click a preview block to highlight its source line.](./demos/locate-en.gif)

The current preview block stays highlighted while you type. Use **Toggle current passage highlighting** to switch it on or off, including in focus mode. The preview also marks matching text in that block when the editor selects a search result. Enable **Link text selections** to select matching source text from the preview. This requires a unique match within one block.

## Editing

While you type, the preview keeps its text, scroll position, and highlight steady. It updates after a pause (450 ms by default) or as soon as you insert a line break. Choosing an input method candidate or wrapping a line on screen does not trigger an immediate update. You can still scroll manually.

Adjust **Settings → Dual View → Preview delay** to change the wait. Updates preserve saved values, including the previous 120 ms default. Notes longer than 3,000 lines use a minimum delay of 200 ms for ordinary typing.

- **Tasks.** Toggle standard Markdown tasks in the preview. Each change updates a single character in the editor and supports undo. Custom task states, embedded notes, and ambiguous locations are excluded.
- **Properties.** Edit YAML or use the native Properties panel. Both views reflect the change. Set **Settings → Editor → Properties in document** to **Visible** to display the panel.
- **Images.** Click a standalone image to expand it, double-click to locate its source, or hold **Option** (macOS) or **Alt** (Windows and Linux) and drag horizontally to change its display width. If your window manager intercepts this gesture, enable **Resize images with Shift**. Press **Escape** to cancel. The image file remains unchanged.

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

Use Node.js 24, pnpm 10.27.0, and Chrome or Chromium. Set `CHROME_PATH` to the browser executable if needed.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
pnpm test
```

The [build workflow](./.github/workflows/build.yml) builds `main.js` and runs browser tests with CodeMirror and simulated Obsidian views on macOS, Windows, and Ubuntu. These checks do not launch the Obsidian desktop app.

To package locally, run `pnpm run package` with a POSIX shell and `zip`. The Ubuntu job builds and verifies `dist/dual-view.zip` and `dist/dual-view-source.zip`. Tagged builds generate provenance attestations and publish the GitHub Release after Ubuntu and Windows verification pass, while macOS verification runs in parallel without blocking releases.

## License

[MIT](./LICENSE) · Copyright © 2026 Devil
