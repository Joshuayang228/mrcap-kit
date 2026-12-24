# mrcap-kit

瓶盖先生个人 App 工厂的**零依赖工程脚手架中台**（MIT 开源），将 `mrcap-ui` 与 `mrcap-llm` 装配成 10 秒开箱的新项目底座。

## 内置模板

- **`web-fullstack`**（默认）：Vite 6 + React 19 + Tailwind v4 + Express 5 + `mrcap-ui#v0.9.0` + `mrcap-llm#v0.4.0`，内置：
  - 开箱即用的「外观 + 21 项 Provider 模型连接 + 拉取模型 + 测试连接 + JSON 备份」设置弹窗
  - 通过 `mrcap-data/json`（v0.3.1）复用安全路径、原子 JSON 和限长账本，支持 Node 20，无需 SQLite
  - 双 AST 门禁测试（`mrcap-ui/gate` + `mrcap-llm/gate`）
- **`web-static`**：纯前端轻量工具站（Vite 6 + React 19 + Tailwind v4 + `mrcap-ui#v0.9.0` + `localStorage` + `mrcap-ui/gate`），零后端，适合直接部署静态托管。

## 快速使用

```bash
node bin/create.mjs ./my-new-app --template web-fullstack --title "新应用" --desc "一句话定位"
```

如需同时生成精简的 `AGENTS.md` / `CLAUDE.md` / `docs/progress.md`，附加 `--vault`。

## 模板自检

```bash
npm run verify
```

`verify` 会运行 CLI 单元测试，并在临时目录真实生成全部模板、执行 `tsc --noEmit`、`vitest run`（含双 AST 门禁）与 `vite build`。

验证还覆盖生产包交互、Windows 兼容启动入口、服务健康检查和无效备份拒绝写入。默认复用本仓开发依赖。设置环境变量 `KIT_CLEAN_INSTALL=1` 后执行 `npm run verify`，会分别在两个临时项目独立安装依赖。

## 全栈项目运行与数据

生成项目后进入项目目录，运行 `npm install` 和 `npm run dev`。要在本机预览生产构建，先运行 `npm run build`，再运行 `npm start`，访问 `http://127.0.0.1:3080/`。启动脚本使用开发依赖 tsx。

首次运行可从进程环境变量 `LLM_BASE_URL`、`LLM_MODEL` 读取初值。保存后的非空设置优先。备份只包含业务数据，导入要求版本为 1 且含 notes 数组。确认替换会覆盖现有记录，包括导入空数组的情况。遇到损坏的本地文件请先复制原件再恢复。


### 本地模型用量账本

全栈模板会把每次模型调用的服务商、协议、模型、成功状态、耗时和用量保存在 data/usage.json，并提供 GET /api/usage/summary。不会保存提示词、模型回复或 API Key。

## 拾页 · 独立消费示例

在仓库根目录执行以下命令。生成器拒绝覆盖已有项目，重复验证可传入一个新目录。

```sh
npm run example:notes
cd examples/notes
npm install
npm test
npm run build
npm start
```

打开 http://127.0.0.1:3080/ 。无需模型即可保存和搜索笔记。只有点击 AI 整理才发送正文。示例通过脚手架生成基础工程，业务增量保存在 examples/source。生成目录不提交。

用量面板默认请求 `GET /api/usage/records` 获取最近 2000 条记录，按浏览器本地日期、功能和模型筛选；也支持传入可选且稳定的 `loadRecords(signal: AbortSignal): Promise<UsageRecord[]>` 注入本地读取（桌面端/多端复用，变更引用会中断旧请求并重读，读取失败时展示错误且不回退发网）。`GET /api/usage/summary` 保留服务端今日统计。一个生成调用按 SDK 的一次 onUsage 回调记录，JSON 修复会另计，内部网络重试不单列。未上报的用量不参与估算。文本按服务商、协议和模型保存人民币单价，未单独定价时沿用旧版协议单价。自定义代理的同协议同名模型合并统计。接入配音或识别时，将 observeUsage(dataDir) 传给语音请求的 onUsage。语音单列输入字符数或字节数，不计入文本估价。账本只支持单服务进程写入，不包含在业务备份内。

含中文的名称会加入稳定摘要以隔离静态应用的存储键。重新生成旧项目时请先导出数据，核对应用归属后再导入。已有项目不会自动迁移。

## 设置与用量唯一维护源（`mrcap-kit/settings-source`）

`templates/web-fullstack` 中的以下三份文件作为跨项目唯一维护源，通过零依赖 ESM 子路径 `mrcap-kit/settings-source` 对外提供只读渲染与漂移检查（支持 `npm pack` 离线独立消费与 TypeScript 类型解析）：

- `src/components/SettingsModal.tsx`
- `src/components/UsagePanel.tsx`
- `server/usage-ledger.ts`

```js
import {
  SETTINGS_SOURCE_FILES,
  renderSettingsSource,
  checkSettingsSource,
} from 'mrcap-kit/settings-source'

const rendered = renderSettingsSource({ appName: 'my-app' })
const report = checkSettingsSource({ targetDir: '/path/to/app', appName: 'my-app' })
```

安全与边界约束：

- 仅允许固定三文件列表，不接受自定义路径；严格校验 `appName`（仅 `[a-z0-9._-]`、以字母或数字起止、不含 `..`、长度 1–100）。
- `checkSettingsSource` 严格只读，不写入或自动覆盖目标文件；兼容 CRLF / LF 换行差异，可发现缺失、内容篡改、目录顶替与软链逃逸，返回仅含状态、原因与 SHA-256 摘要，不输出任何源码或目标文件内容。
