# mrcap-kit 架构与质量说明

## 1. 目录结构

```text
mrcap-kit/
├── bin/create.mjs              # 零依赖 CLI 入口
├── src/scaffold.mjs            # 模板复制、占位符替换、可选 --vault 骨架生成
├── src/settings-source.mjs     # 全栈设置/用量 3 文件唯一维护源渲染与只读漂移检查（mrcap-kit/settings-source）
├── src/settings-source.d.ts    # mrcap-kit/settings-source 类型声明
├── templates/
│   ├── web-fullstack/          # Vite + React 19 + Tailwind v4 + Express 5 + mrcap-ui + mrcap-llm
│   └── web-static/             # Vite + React 19 + Tailwind v4 + mrcap-ui 纯前端工具站
├── skills/mrcap-kit.md         # AI 建新项目协作规范
└── tests/
    ├── interactions.mjs        # 生产包设置、导入和浏览器存储回归
    ├── scaffold.test.mjs       # CLI 与边界保护单元测试
    ├── settings-source.test.mjs # 唯一维护源一致、漂移/缺失、安全校验与 npm pack 离线消费测试
    ├── usage-panel.test.mjs    # UsagePanel 默认 Web 读取与本地 loadRecords 注入/失败/竞态/卸载测试
    └── verify-templates.mjs    # 端到端实生两套模板并验证 tsc / vitest(含双 AST 门禁) / vite build
```

## 2. 防腐烂校验机制

脚手架模板最大的风险是上游依赖升级后模板悄悄编译失败或违反最新门禁。`npm run verify` 每次都会把两套模板真实生成到临时目录，链接本仓已安装的真实 `mrcap-ui#v0.9.0` 与 `mrcap-llm#v0.4.0`，执行类型检查、AST 门禁和 Vite 生产构建，随后挂载生产包验证交互并启动全栈服务。设置 `KIT_CLEAN_INSTALL=1` 时，每套模板在临时目录中独立安装依赖。

## 3. 复用边界和验收

UI 包提供视觉组件，LLM 包负责协议和用量事件。全栈模板提供设置、账本、存储与 API。示例只增加笔记与摘要流程。生成后的源文件由消费项目持有，升级 Kit 不会自动修改旧应用；需要与全栈设置/用量三文件保持对齐的消费仓可通过固定版本的 `mrcap-kit/settings-source` 进行只读漂移检查或获取渲染源。

每次改模板运行 npm run verify。发布前在干净目录执行示例安装和构建，启动后用隔离存储检查以下流程。

1. 无密钥保存笔记，刷新后搜索。切换主题和字号，在桌面和 340px 窄屏记录截图。
2. 在设置中指定测试模型，分别验证成功和失败，核对调用来源、Token、缓存和未知用量。
3. 配置输入每百万 1 元、输出每百万 2 元。无缓存输入 32、输出 8 的预估应为 0.000048 元。
4. 导出、取消导入，再确认恢复。非法备份不能写入，损坏存储不得自动重置。
