# AGENTS.md — mrcap-kit 项目权威规则

<!-- RULE_HIERARCHY:START -->
> 规则层级：**L4 · 独立项目规则**
> 规则链（父 → 子）：`L1 <Vault>/AGENTS.md` → `L2 <Vault>/积核/项目/AGENTS.md` → `L3 <Vault>/积核/项目/个人项目/AGENTS.md` → `L3.5 <Vault>/积核/项目/个人项目/中台/AGENTS.md` → `L4 <Vault>/积核/项目/个人项目/中台/mrcap-kit/AGENTS.md`
> 加载约定：仅适用于 `<Vault>`（`瓶盖的AI碎碎念`）内部；始终按父 → 子读取。若 Agent 从子目录或独立 Git repo root 启动且未自动加载上层规则，必须主动补读；冲突时近层优先，安全红线不可覆盖。
<!-- RULE_HIERARCHY:END -->

> `AGENTS.md` 是本项目面向所有开发 Agent 的 canonical source。
> Claude Code 通过同目录 `CLAUDE.md` 的 `@AGENTS.md` 导入；其他工具直接读取。

## 项目定位

`mrcap-kit` 是瓶盖先生个人 App 工厂的**零依赖工程脚手架中台**（开源仓库 `Joshuayang228/mrcap-kit`），负责把 `mrcap-ui`、`mrcap-llm`、外观与模型设置面板、原子本地存储与双 AST 门禁装配成 10 秒开箱的工程模板。

## 与 L2 `_template/` 的边界

- L2 `积核/项目/_template/` 负责 Vault 协作规则与四维文档骨架；
- `mrcap-kit` 负责可运行代码工程模板（开源，不含任何私有路径）；仅在显式传入 `--vault` 参数时附带精简 Vault 协作骨架。

## 硬约束

- 脚手架 CLI（`bin/create.mjs` 与 `src/scaffold.mjs`）严禁引入任何第三方运行时依赖，仅使用 Node 20+ 标准库。
- 任何模板改动必须通过 `npm run verify`（CLI 单测 + 在临时目录真实生成全部模板并跑通 `tsc`、`vitest` 双 AST 门禁与 `vite build`），杜绝“模板发霉”。
- 模板中预装的 `mrcap-ui` / `mrcap-llm` 版本必须指向已真实发布的 Git Tag。
