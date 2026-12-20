# mrcap-kit

瓶盖先生个人 App 工厂的**零依赖工程脚手架中台**（MIT 开源），将 `mrcap-ui` 与 `mrcap-llm` 装配成 10 秒开箱的新项目底座。

## 内置模板

- **`web-fullstack`**（默认）：Vite 6 + React 19 + Tailwind v4 + Express 5 + `mrcap-ui#v0.7.1` + `mrcap-llm#v0.1.2`，内置：
  - 开箱即用的「外观 + 21 项 Provider 模型连接 + 拉取模型 + 测试连接 + JSON 备份」设置弹窗
  - 防路径穿越的原子 JSON 本地存储
  - 双 AST 门禁测试（`mrcap-ui/gate` + `mrcap-llm/gate`）
- **`web-static`**：纯前端轻量工具站（Vite 6 + React 19 + Tailwind v4 + `mrcap-ui#v0.7.1` + `localStorage` + `mrcap-ui/gate`），零后端，适合直接部署静态托管。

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

全栈模板会把每次模型调用的 provider、model、成功状态、耗时和 Token 统计保存在 data/usage.json，并提供 GET /api/usage/summary。不会保存提示词、模型回复或 API Key。
