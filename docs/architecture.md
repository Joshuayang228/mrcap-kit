# mrcap-kit 架构与质量说明

## 1. 目录结构

```text
mrcap-kit/
├── bin/create.mjs              # 零依赖 CLI 入口
├── src/scaffold.mjs            # 模板复制、占位符替换、可选 --vault 骨架生成
├── templates/
│   ├── web-fullstack/          # Vite + React 19 + Tailwind v4 + Express 5 + mrcap-ui + mrcap-llm
│   └── web-static/             # Vite + React 19 + Tailwind v4 + mrcap-ui 纯前端工具站
├── skills/mrcap-kit.md         # AI 建新项目协作规范
└── tests/
    ├── interactions.mjs        # 生产包设置、导入和浏览器存储回归
    ├── scaffold.test.mjs       # CLI 与边界保护单元测试
    └── verify-templates.mjs    # 端到端实生两套模板并验证 tsc / vitest(含双 AST 门禁) / vite build
```

## 2. 防腐烂校验机制

脚手架模板最大的风险是上游依赖升级后模板悄悄编译失败或违反最新门禁。`npm run verify` 每次都会把两套模板真实生成到临时目录，链接本仓已安装的真实 `mrcap-ui#v0.7.1` 与 `mrcap-llm#v0.1.1`，执行类型检查、AST 门禁和 Vite 生产构建，随后挂载生产包验证交互并启动全栈服务。设置 `KIT_CLEAN_INSTALL=1` 时，每套模板在临时目录中独立安装依赖。
