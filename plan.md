# Plan — 未完成计划

## manine 项目待办（跨项目依赖）

| # | 任务 | 说明 |
|---|------|------|
| 1 | **IPython 交互模式** | 类似 `manimgl` 的 `-e`/embed。目前 manine 没有交互模式，RunScene 只能用非交互的 `manine file.py Scene -p` |
| 2 | **`-se` 等价参数** | manine 不支持行号参数（manimgl 有 `-se` 和 `-e`），Reload 工作流依赖此功能 |
| 3 | **`checkpoint_paste()` 函数** | manine 中没有此函数，CheckpointPaste 三个变体无法使用 |
| 4 | **`--prerun` 等价 flag** | Render 命令需要此参数，manine 中不存在 |

## 扩展自身优化

| # | 任务 | 说明 |
|---|------|------|
| 5 | **更多后端支持** | 考虑支持社区版 `manim`（manim ce），代码中已有 `backend` 配置框架，只需加命令模板 |
| 6 | **快捷键冲突梳理** | 逐个验证所有快捷键在 macOS 和 Windows/Linux 下不与 VS Code 内置键位冲突 |
| 7 | **媒体目录配置** | OpenMirroredDirectory 的路径映射可在 settings.json 中配置，需要验证 macOS 和 Linux 兼容性 |
| 8 | **错误处理增强** | 当 manimgl 因 Python 语法错误失败时（embed 注入到非法位置），给出友好提示而不是显示 stack trace |

## 将来可优化

| # | 任务 | 说明 |
|---|------|------|
| 9 | **Shell Integration API** | VS Code 的 `window.onDidWriteTerminalData` 可以监听终端输出，理论上可以实现类似 Sublime 的 IPython 状态自动检测，使 RunScene 一个快捷键自动判断 reload vs full command |
| 10 | **自动保存 toggle** | 加配置项允许用户关闭"执行前自动保存" |
| 11 | **多场景管理** | 一个文件中多个 Scene 类的场景选择器 |
| 12 | **manimgl `-a` autoreload** | manimgl 有 `-a` flag 开启自动 reload，扩展可加对应配置 |
| 13 | **Render 输出预览** | Render 完成后自动打开输出文件（图片/视频） |
