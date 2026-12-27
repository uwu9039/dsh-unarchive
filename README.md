# dsh-unarchive

[![npm version](https://img.shields.io/npm/v/dsh-unarchive)](https://www.npmjs.com/package/dsh-unarchive)
[![npm downloads](https://img.shields.io/npm/dm/dsh-unarchive)](https://www.npmjs.com/package/dsh-unarchive)
[![license](https://img.shields.io/npm/l/dsh-unarchive)](./LICENSE)

归档会话回收站 · An archived-session recycle bin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH).

按项目或标题找回归档会话，预览后恢复到原工作区。可选的归档二次确认默认关闭。

Filter archived sessions, preview their content, and restore the matches to their original workspaces. An optional archive confirmation (off by default) is included.

> 独立第三方插件，与 DeepSeek 无隶属关系。Independent third-party plugin, not affiliated with DeepSeek.

---

## 查找旧会话 / Find archived sessions

点击右下角「归档」打开面板。输入 `repo 画布`，只会看到同时包含两个词的记录。匹配范围包括会话标题、工作区名称、路径和会话 ID。输入内容留在面板内，关闭面板就清空。筛选不读取消息正文，也不调用预览接口。

The Archive panel filters the metadata it has already loaded. Enter `repo canvas` to match both terms, even across fields. Paths accept either slash style. Select **Restore 3 matches** to review the count before confirming. Changing the filter cancels any pending confirmation. Press `Esc` to cancel, clear the filter, then close the panel.

<p>
  <img alt="按项目和标题筛选出的三条示例会话" width="46%" src="./docs/search-zh.png">
  <img alt="Three matching sessions in the English dark theme" width="46%" src="./docs/search-en.png">
</p>

截图使用模拟数据。列表沿用宿主的 500 个归档 ID 上限，超过上限时面板底部会说明范围。筛选和恢复只作用于当前列表。

Screenshots use demo data. The panel indicates when only the first 500 archived IDs have been checked. Only listed sessions are available for filtering and recovery.

## 功能 / Features

| 功能 | 说明 |
|---|---|
| 归档列表 | 右下角悬浮按钮打开浮层面板，按工作区分组、组内按创建时间倒序；空态、总数、中英文界面 |
| 内容预览 | 行内展开会话开头与最近消息：第一条用户消息、最近 1–2 条消息文本、消息/工具统计、最后活动时间；单条 ≤200 字符，只提取 `text` 块，不展示工具参数与附件 |
| 单个恢复 | 优先调用宿主原生恢复接口，将会话放回原工作区 |
| 批量恢复 | 至少两条结果时可用，二次确认后逐个恢复已列出的匹配项。部分失败时可单独重试 |
| 归档二次确认 | 默认关闭；开启后从侧边栏右键归档前弹确认框（Esc / 遮罩 / 取消均可取消）；包装 `workspaces.archiveSession`，fail-open |
| 设置 | 面板「设置」页签：`confirmOnArchive` / `showButton` / `previewEnabled`；即时生效，持久化到 `~/.dsh/unarchive/settings.json` |

## 安装 / Install

从 npm 安装，或下载 [GitHub Release 安装包](https://github.com/uwu9039/dsh-unarchive/releases/tag/v0.2.0)。选择一种方式安装后重启 DSH Web。

```bash
dsh plugin --profile web add dsh-unarchive@0.2.0
```

在仓库根目录本地构建并运行测试。测试使用模拟会话，不需要运行 DSH。

```bash
npm install
npm run build
npm test
```

安装从 GitHub 下载的包或本地构建的包。使用下载文件时跳过 `npm pack`。

```bash
npm pack
dsh plugin --profile web add ./dsh-unarchive-0.2.0.tgz
```

官方参考：[打包与安装插件 (basic/publish)](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.4.0-rc.1/docs/user/develop/basic/publish.zh.md)

## 配置 / Configuration

`cordis.yml` 的 `config:` 块（Schemastery 校验，默认值见 schema）：

```yaml
- id: unarchive
  name: dsh-unarchive
  config:
    confirmOnArchive: false   # 归档二次确认（默认关）
    showButton: true          # 显示右下角入口
    previewEnabled: true      # 内容预览
```

## 兼容性 / Compatibility

- 插件 `0.2.0` 支持 DSH `0.3.x` 和 `0.4.x`，保留旧版 Desktop `0.2.1` 的读取方式。Web 实测版本为 [0.3.0-rc.2](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.2) / [0.3.0-rc.5](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.5) 和 [0.4.0-rc.1](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-rc.1)。
- DSH 0.4 通过默认环境提供目录，0.3 使用工作区路径。按工作区 ID 分组，即使标题和目录相同也会分开显示。目录不可用时依旧可以按标题或会话 ID 查找。
- 可选的单条归档确认默认关闭。取消或 60 秒未确认时保留会话。宿主的停止任务确认仍然生效。
- Tested on DSH Web `0.3.0-rc.2`, `0.3.0-rc.5` and `0.4.0-rc.1`. Previews include user and assistant text. The archive guard is optional and expires after 60 seconds.
- 依赖公开服务：`workspaceRegistry`（`archivedSessionIds` 为公开 API；恢复优先使用 `unarchiveSession`，旧版才走 `enqueueOperation` / `requireState` / `setState` / `sessionKnown`，与原生 `archiveSession` 同一串行化队列）、`sessionQuery`（列表/标题/预览）、`webServer`（HTTP API）、客户端 `workspaces` / `locale`。预览超时不依赖特定版本的定时器服务。
- 任一依赖缺失即相应功能降级，不阻塞原生归档（fail-open）。
- 卸载后仅残留设置文件 `~/.dsh/unarchive/settings.json`，其余由插件清理还原。

## 架构 / Architecture

```
src/index.js   宿主插件：恢复 / 列表 / 预览 / 标题 / 设置 HTTP API（同源 /dsh-unarchive/api/*）
src/client.js  客户端插件：右下角悬浮按钮 + 浮层面板 + 行内预览 + 设置页签
               + 归档二次确认（包装 workspaces.archiveSession）
```

数据流：

```
恢复 → registry.unarchiveSession
     → domain 持久化写 → domain/changed → host-apiproxy watcher
     → host/archived-sessions-changed 推送 → 客户端 store → 侧边栏与面板即时刷新
```

## 边界 / Out of scope

不做删除/清空归档、不搜索消息正文、不做"恢复并打开"、不兼容 `headless` UI、不展示工具参数与附件。

## 许可 / License

[MIT](./LICENSE)。
