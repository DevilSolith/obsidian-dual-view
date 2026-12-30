# Dual View

[English](./README.md) · [Obsidian 插件市场](https://community.obsidian.md/plugins/dual-view) · [MIT](./LICENSE)

在同一标签页内编辑 Markdown 并查看渲染结果。编辑区与预览区始终打开同一篇笔记，支持左右或上下分栏。

**适用于 Obsidian 桌面版 1.15.1 及以上版本** · macOS、Windows、Linux

目前仅在 Mac 上做过真机测试。自动化检查面向三个桌面系统，Windows 和 Linux 仍待在 Obsidian 客户端中验证。

## 安装

打开 **设置 → 第三方插件 → 浏览**，搜索 **Dual View**，安装后启用。

手动安装时，从[最新版本](https://github.com/DevilSolith/obsidian-dual-view/releases/latest)下载 `main.js`、`manifest.json` 和 `styles.css`，放入笔记库的 `.obsidian/plugins/dual-view/` 目录。重新加载 Obsidian 并启用插件。更新时保留 `data.json`。

## 滚动与定位

滚动任一栏，另一栏跟随到对应段落。滚动时按住 **Option**（macOS）或 **Alt**（Windows、Linux）可临时单独浏览一栏，松开后正常滚动即可恢复同步。

在 **设置 → Dual View** 中开启**仅跟随编辑区**，即可在预览区向下阅读，编辑区保持原位。执行命令**将预览定位到光标所在行**可回到正在编辑的位置，关闭同步滚动时也能使用。

![从编辑区向下滚动，再从预览区向上滚动。](./demos/scroll-zh.gif)

单击预览内容可高亮对应源码行。移动光标、滚动或切换焦点时高亮保留，单击其他段落时切换，在编辑区修改内容后清除。双击文字可定位到对应字符，无法唯一匹配时定位到行首。

![单击预览段落定位源码。](./demos/locate-zh.gif)

预览区标出光标所在段落，连续输入时保持高亮。执行命令**切换当前段落高亮**可以随时开关，专注模式下也可使用。使用编辑器搜索并选中结果时，预览区会标出当前段落中的匹配文字。启用**同步选中文字**后，在预览区选中可唯一匹配的单段文字，编辑区也会选中对应源码。

## 编辑

连续输入时，预览正文、滚动位置和段落高亮保持不变，仍可主动滚动。停笔后默认等待 450 毫秒再刷新，实际插入换行时立即刷新。输入法组词期间会继续等待，回车选词和屏幕自动折行均不会触发换行刷新。

可在**设置 → Dual View → 预览更新延迟**中调整等待时间。升级会保留已保存的值，包括旧默认值 120 毫秒。超过 3000 行的笔记在普通输入后至少等待 200 毫秒。

- **任务**　直接勾选预览中的标准 Markdown 任务。每次只修改任务标记中的一个字符，支持撤销。自定义任务状态、嵌入笔记和定位不明确的内容不参与写入。
- **笔记属性**　修改 YAML 或原生属性面板，两侧同步更新。如需显示面板，在 **设置 → 编辑器 → 笔记属性** 中选择 **显示**。
- **图片**　单击独占一行的图片可放大，双击定位源码。按住 **Option**（macOS）或 **Alt**（Windows、Linux）水平拖动可调整显示宽度。如果系统用此手势移动窗口，可开启**用 Shift 调整图片大小**。按 **Esc** 取消，原图文件保持不变。

![编辑 YAML 数字字段，在预览区勾选属性。](./demos/properties-zh.gif)

## 布局与设置

通过笔记顶部的**编辑、双栏、预览**切换模式。拖动分隔线调整比例，双击恢复等分。分隔线获得焦点后也可使用方向键和 **Enter**。

在 **设置 → Dual View** 中调整分栏方向、编辑区占比、预览排版和刷新延迟。左右分栏默认在标签宽度小于 800 像素时暂时收起预览，恢复宽度后还原双栏。手动选择优先，上下分栏不受宽度阈值影响。

通过命令面板或 **设置 → 快捷键** 交换两栏、切换分栏方向、切换单栏与双栏、暂停同步、启用专注模式或打字机滚动。界面跟随 Obsidian 语言，支持英文、简体中文及繁体中文。

### 按笔记设置

启用**读取布局属性**后，插件在打开笔记时读取以下可选字段，不会主动添加字段。

```yaml
---
dual-view: split
dual-view-ratio: 40
dual-view-sync: true
---
```

| 属性 | 可选值 |
| --- | --- |
| `dual-view` | `edit` 编辑、`split` 双栏、`preview` 预览 |
| `dual-view-ratio` | 编辑区占比，取值 20 至 80 |
| `dual-view-sync` | `true` 或 `false` |

排除文件夹中的笔记默认以编辑模式打开。其余笔记的布局属性优先于已记忆的布局和默认值。

## 隐私与兼容性

插件免费，无需账号，不主动联网，不收集使用数据。偏好设置保存在笔记库中，标签状态保存在本机。**按笔记记忆布局**默认关闭。启用后在本机记录最近 300 篇笔记的路径、布局和滚动位置，关闭后清除记录。

插件使用原生编辑器和渲染器。调整原生结构的主题或插件可能影响布局和定位。嵌入内容或动态生成的内容可能没有对应的源码行。演示使用示例笔记，并添加了字幕和模拟指针。

## 构建与测试

需要 Node.js 24、pnpm 10.27.0 和 Chrome 或 Chromium。浏览器安装在非默认位置时可用 `CHROME_PATH` 指定可执行文件。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm run build
pnpm test
```

[构建流程](./.github/workflows/build.yml)在 macOS、Windows 和 Ubuntu 上构建 `main.js`，使用 CodeMirror 和模拟的 Obsidian 视图运行浏览器测试。此流程不会启动 Obsidian 桌面客户端。

本地打包时需使用兼容 POSIX 的 Shell 和 `zip` 执行 `pnpm run package`。自动化流程在 Ubuntu 上生成并校验 `dist/dual-view.zip` 和 `dist/dual-view-source.zip`。Ubuntu 与 Windows 验证通过后，版本标签任务会自动生成来源证明并发布 GitHub Release，macOS 验证并行运行且不阻塞发布。

## 许可

[MIT](./LICENSE) · Copyright © 2026 Devil
