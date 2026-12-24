# mrcap-kit 新建 App 协作规范

> 当用户要求从零启动一个新个人 App 或小工具时，优先使用 `mrcap-kit` 生成底座，不再手搓空白 Vite/Express/Tailwind 工程。

## 1. 选型

| 模板 | 适用场景 | 预装中台 |
|---|---|---|
| `web-fullstack`（默认） | 带大模型、本地文件持久化、移动端 PWA/未来套壳的独立 AI App | `mrcap-ui` + `mrcap-llm` + 双 AST 门禁 + 原子存储 + 设置弹窗 |
| `web-static` | 无需后端、纯浏览器运行的轻量工具站（可直推 Cloudflare Pages / GitHub Pages） | `mrcap-ui` + UI AST 门禁 + 本地持久化 |

## 2. 一键初始化命令

```bash
node "<中台路径>/mrcap-kit/bin/create.mjs" "<新项目路径>" \
  --template web-fullstack \
  --title "我的新应用" \
  --desc "一句话产品定位" \
  --vault
```

## 3. 生成后必跑

```bash
npm install
npm run test   # 验证 mrcap-ui/gate + mrcap-llm/gate + 存储不变量
npm run build  # 验证 tsc + Vite 生产构建
```

## 4. 设置与用量唯一维护源（`mrcap-kit/settings-source`）

消费仓（如 `mrcap-ops` 及全栈应用）不应各自手改分叉 `src/components/SettingsModal.tsx`、`src/components/UsagePanel.tsx` 与 `server/usage-ledger.ts`。按固定版本通过 `mrcap-kit/settings-source` 调用：

- `renderSettingsSource({ appName })`：复用脚手架占位符渲染逻辑返回受管 3 份源文件；
- `checkSettingsSource({ targetDir, appName })`：只读核对目标目录是否存在缺失或漂移（CRLF 兼容，不写入目标文件，不输出文件内容）；
- 多端（如 Electron / 本地 IPC）复用 `UsagePanel` 时，无需分叉源码：传入稳定的 `loadRecords(signal: AbortSignal): Promise<UsageRecord[]>`（如模块级函数或 `useCallback`）即可替换默认 `/api/usage/records` 请求；失败时不会回退发网。
