# Dual View

English · [简体中文](./README.zh-CN.md) · [MIT](./LICENSE)

**Currently supported on macOS only.** Requires Obsidian 1.15.1 or later.

Write Markdown on the left and see your rendered note on the right, **in a single tab**. Open a different note and both panes switch together.

## Scroll either pane

Scroll down in the editor and the preview follows. Scroll back up in the preview and the editor follows. Dual View matches source lines, so you can keep your place even when a table or callout takes up more space on one side.

![Scroll down in the editor, then up in the preview. Both panes follow the same section of a photography journal.](./demos/scroll-en.gif)

## Click the preview to find the source

Click a heading, paragraph, list item, table cell, or line of code. The cursor moves to the start of that source line, and the whole line lights up without selecting any text.

![Click Shot list and then Beacon in the preview. The highlight moves to the corresponding source row and stays there when the cursor moves.](./demos/locate-en.gif)

The highlight stays on the line you clicked, even when you scroll, move the cursor, or switch focus. Click another passage to move the highlight. Start editing in the left pane to clear it. Links still open normally, and you can drag to select text.

## Edit properties from either side

Change `frames` from 8 to 12 in the YAML and the number updates in Obsidian’s **Properties** panel. Check **selected** in the panel and the source changes to `selected: true`. Click outside a text field to commit the change.

![A YAML edit updates the native numeric property, then checking a property on the right writes true to the YAML on the left.](./demos/properties-en.gif)

If the panel is missing, choose **Settings → Editor → Properties in document → Visible**. To create the first property in a note, run **Add file property** from the command palette. Obsidian may reformat YAML lists when you edit a property.

Prefer still images? See the [light theme overview](./screenshots/split-en.png) and [dark theme properties](./screenshots/properties-en.png). The demos use a sample note with an added pointer and captions.

## Install on macOS

In Obsidian, open **Settings → Community plugins → Browse**, search for **Dual View**, then select **Install** and **Enable**.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/DevilSolith/obsidian-dual-view/releases/latest), or [build them locally](#build-from-source).
2. Put all three files directly in `.obsidian/plugins/dual-view/` inside your vault. In Finder, press **⌘ ⇧ .** to show hidden folders.
3. Reload Obsidian and enable **Dual View** under **Settings → Community plugins**.

To update manually, disable Dual View, replace the plugin files, and enable it again. Keep `data.json` to retain your preferences.

## Controls and settings

Markdown notes open in **Split** by default. Choose **Edit**, **Split**, or **Preview** in the note header. You can also search for `Dual View` in the command palette or assign shortcuts in **Settings → Hotkeys**.

- Drag the divider to change the ratio. Double-click it to restore equal widths for the current tab. When the divider has focus, use the left and right arrow keys to resize it or **Enter** to reset it.
- To compare two passages, turn off **Sync scrolling** in **Settings → Dual View**. Click-to-source still works.
- Task checkboxes in the note body are read-only in the split preview. Edit `[ ]` or `[x]` on the left, or switch to **Preview** to use native task controls.

In **Settings → Dual View**, set the default view or remember your last choice. The preview refreshes 120 ms after you stop typing. For long notes you can increase the delay to 500 ms.

![Default view, remember the last view, sync scrolling, preview delay, and pane widths](./screenshots/settings-en.png)

The interface follows Obsidian’s language. English, Simplified Chinese, and Traditional Chinese are supported. Other languages use English.

## Compatibility and privacy

- Dual View is a community plugin for Obsidian on Mac. It uses the native editor and renderer. Themes or plugins that rearrange these elements can affect the layout.
- Click-to-source works on ordinary Markdown. Embedded notes, interactive controls, and some generated content have no direct source line in the current note.
- Dual View requires no account or payment. It makes no network requests of its own and collects no analytics. Settings stay in the vault. Per-tab view and width preferences use local storage. Dual View does not keep a separate copy of your note.

## Build from source

Use Node.js 24 and pnpm 10.27.0. Development and testing focus on macOS. The browser test uses Chrome, which you can locate with `CHROME_PATH`. Packaging the ZIPs requires a POSIX shell and `zip`.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
pnpm test
```

The build writes `main.js` at the repository root. Obsidian supplies CodeMirror at runtime. On macOS, `pnpm run package` creates `dist/dual-view.zip` for installation and `dist/dual-view-source.zip` for source distribution. If `tsc` and `esbuild` are already on your PATH, you can run `sh build.sh` directly to create both ZIPs.

The [build workflow](./.github/workflows/build.yml) runs browser tests and checks both ZIPs on macOS. The ZIPs are available as workflow artifacts for 14 days. For version tags, a separate job generates GitHub build provenance for the three files used by Obsidian. Only these files are attached to the release.

## License

[MIT](./LICENSE) · Copyright © 2026 Devil
