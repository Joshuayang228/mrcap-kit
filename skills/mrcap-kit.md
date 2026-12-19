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
