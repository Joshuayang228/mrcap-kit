# mrcap-kit 进展账本

## 进展总览

| 阶段 | 状态 | 一句话 | 文档 |
|------|------|--------|------|
| S0 项目初始化与施工合同 | ✅ 完成 | 落户 `个人项目/中台/mrcap-kit`，明确两套模板与 L2 模板边界 | [v0.1.0 施工合同](requirements/mrcap-kit-v0.1.0-contract.md) |
| S1 两套模板与零依赖 CLI | ✅ 完成 | 完成 `web-fullstack` / `web-static` 模板、`bin/create.mjs` 与 `skills/mrcap-kit.md` | [架构与质量](architecture.md) |
| S2 端到端自检与 v0.1.0 发版 | ✅ 完成 | 实生两套模板全部通过 `tsc` + 双 AST 门禁 + `vite build`，推送 `Joshuayang228/mrcap-kit#v0.1.0` | [v0.1.0 施工合同](requirements/mrcap-kit-v0.1.0-contract.md) |
| S3 设置与用量唯一维护源接口 | ✅ 完成 | 新增零依赖 ESM 子路径 `mrcap-kit/settings-source`（渲染 + 只读差异检查 + `npm pack` 离线实证） | [架构与质量](architecture.md) |

---

## 流水记录

### 2026-12-19

- **【完成】** 发布 `mrcap-kit` `v0.1.0` 并推送至 `https://github.com/Joshuayang228/mrcap-kit`；`npm run verify`（3/3 CLI 单测 + `web-fullstack` 与 `web-static` 两套模板实生 `tsc` / 双 AST 门禁 / `vite build`）100% 通过。
- **【决策】** 建立 `个人项目/中台/mrcap-kit` 独立开源仓，首版聚焦 `web-fullstack`（全栈 AI 工具）与 `web-static`（静态工具站），预装 `mrcap-ui#v0.6.1` 与 `mrcap-llm#v0.1.0`，并提供可选 `--vault` 参数按需生成个人 Vault 协作骨架。

### 2026-12-20

- v0.1.1 升级 UI v0.7.1 和 LLM v0.1.1，修复 Windows 入口、备份覆盖、损坏数据回退、模型列表竞态与文案转义。新增独立安装、真实服务及生产包交互检查。

### 2026-12-20 · v0.2.0

- 新增拾页示例生成入口、用量明细与估价、串行写入和损坏保护。统一模板与锁文件的 LLM v0.1.2 依赖。
- 验收覆盖回环模型成功及失败、设置保存、备份回读、340px 截图和独立安装。演示模型只用于测试。

## 主题选择器同步

两套模板固定到 mrcap-ui v0.9.0。全栈设置复用 ThemePicker，交互回归覆盖选中状态与实际主题同步。

### v0.3.0 · 设置与用量唯一维护源

- **【完成】** 复用 `src/scaffold.mjs` 的 `renderPlaceholders` 新增公开 ESM 子路径 `mrcap-kit/settings-source`（`src/settings-source.mjs` + `src/settings-source.d.ts`），以 `templates/web-fullstack` 现有 `src/components/SettingsModal.tsx`、`src/components/UsagePanel.tsx`、`server/usage-ledger.ts` 为固定允许列表唯一维护源，提供 `renderSettingsSource` 与只读 `checkSettingsSource`。
- **【决策】** 严格保持只读与零运行依赖：不写入目标文件、不接受任意路径、强制 `appName` 安全校验、按字节归一 CRLF/LF、防软链/目录顶替篡改、结果仅返回状态与 SHA-256 不输出文件内容。

### v0.3.1 · 用量面板支持本地读取

- **【完成】** `templates/web-fullstack/src/components/UsagePanel.tsx` 新增可选且稳定的 `loadRecords(signal: AbortSignal): Promise<UsageRecord[]>` 注入点（默认仍走 `/api/usage/records`，失败不回退发网，覆盖刷新/卸载/过期响应保护），并补齐离线 DOM 回归 `tests/usage-panel.test.mjs`。
