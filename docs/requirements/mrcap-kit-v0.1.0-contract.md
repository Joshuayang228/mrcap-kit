# mrcap-kit v0.1.0 施工合同

- **目标仓库**：`积核/项目/个人项目/中台/mrcap-kit`（GitHub：`Joshuayang228/mrcap-kit`，MIT）
- **预装中台基线**：`mrcap-ui#v0.6.1` + `mrcap-llm#v0.1.0`

## 1. 本次完整边界（v0.1.0）

### 必做项
1. **模板一：`web-fullstack`（全栈 AI 工具 / 移动优先 PWA 主力模板）**
   - 技术栈：Vite 6 + React 19 + Tailwind v4 + TypeScript 5.8 + Express 5 + Zod 4 + Vitest
   - 预装 `mrcap-ui#v0.6.1`：首屏零闪屏 `startup.js`、4 套主题 + 3 档字号切换、隐形细滚动条
   - 预装 `mrcap-llm#v0.1.0`：唯一配置工厂（`server/llm-config.ts`）、脱敏设置读取/保存、连接测试（`testConnection`）、三协议模型发现（`listModels`）
   - 现成「外观与模型设置弹窗」（`src/components/SettingsModal.tsx`）：用 `mrcap-ui` + `mrcap-llm` 组合，含 21 项 Provider 预设、测试连接、拉取模型、4 主题与 3 字号切换、JSON 数据一键导出/导入备份
   - 原子本地存储（`server/json-store.ts`）：防路径穿越路径校验 + 临时文件原子 rename 落盘
   - 双 AST 门禁测试（`tests/gates.test.ts`）：开箱启用 `mrcap-ui/gate`（18 条规则）+ `mrcap-llm/gate`（3 条规则）
2. **模板二：`web-static`（纯前端静态工具站模板）**
   - 技术栈：Vite 6 + React 19 + Tailwind v4 + TypeScript 5.8 + Vitest，零后端
   - 预装 `mrcap-ui#v0.6.1` + `startup.js` + 主题/字号持久化 + `localStorage` 导入导出 + `mrcap-ui/gate` 门禁测试
3. **零依赖脚手架 CLI（`bin/create.mjs` + `src/scaffold.mjs`）**
   - 支持 `--template web-fullstack|web-static`、`--title`、`--desc`、`--vault`（可选生成精简 Vault 协作 `AGENTS.md`/`CLAUDE.md`/`docs/progress.md`）
   - 防覆盖非空目录、自动替换占位符、自动还原 `gitignore` 为 `.gitignore`
4. **模板防腐烂端到端自检（`npm run verify`）**
   - CLI 单元测试 + 临时目录实生 `web-fullstack` 与 `web-static` 两套工程，运行 `tsc --noEmit`、`vitest run`（含双 AST 门禁）与 `vite build` 全部通过
5. **AI 协作指南**：`skills/mrcap-kit.md`

### 明确不做（留待 v0.2.0）
- Electron / Tauri 桌面模板（等下一款桌面工具确定主力技术栈后再沉淀）
- Capacitor Android/iOS 原生壳自动生成（`web-fullstack` 已保留移动端安全区与 `h-dvh` 适配，按需挂载 Capacitor）
