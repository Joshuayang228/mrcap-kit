# mrcap-kit

瓶盖先生个人 App 工厂的**零依赖工程脚手架中台**（MIT 开源），将 `mrcap-ui` 与 `mrcap-llm` 装配成 10 秒开箱的新项目底座。

## 内置模板

- **`web-fullstack`**（默认）：Vite 6 + React 19 + Tailwind v4 + Express 5 + `mrcap-ui#v0.6.1` + `mrcap-llm#v0.1.0`，内置：
  - 开箱即用的「外观 + 21 项 Provider 模型连接 + 拉取模型 + 测试连接 + JSON 备份」设置弹窗
  - 防路径穿越的原子 JSON 本地存储
  - 双 AST 门禁测试（`mrcap-ui/gate` + `mrcap-llm/gate`）
- **`web-static`**：纯前端轻量工具站（Vite 6 + React 19 + Tailwind v4 + `mrcap-ui#v0.6.1` + `localStorage` + `mrcap-ui/gate`），零后端，适合直接部署静态托管。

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
