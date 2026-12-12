# 来源与发布边界

目前仅限本地研究。未确认原作授权，未提交发布。以下为工作区文件记录。

|类别|来源与状态|
|---|---|
|SWF、AS2、文本和衍生图片音频|用户提供的 broeib/Boxhead 副本。原作授权待确认。保留源文件，生成物在 .local 和 dist-remake 内，未纳入 Git|
|参考包装代码|原 README 标注 MIT，根目录未见独立 LICENSE，范围仍需确认|
|网页依赖|package-lock.json 记录 Ruffle 0.6.0 为 MIT 或 Apache-2.0，PeerJS 1.5.5 为 MIT。public/ruffle 保留两份许可|
|开发工具|Vite 6.4.3、Vitest 3.2.7、happy-dom 20.14.5 为 MIT，TypeScript 5.9.3 为 Apache-2.0。FFDec 随附 GPL v3 文本及 lib 下各依赖声明|
|新增实现|apps/remake、src/remake、提取工具与回放由本项目新增。涉及原版数据和逻辑的发行授权尚待核实|

发布前逐项确认代码、改编、图形、声音、字体、名称、分发渠道、依赖声明和平台要求。不要公开上传、推送、部署或提交审核。现有 .github/workflows 包含面向 main 推送和 PR 的 Cloudflare Pages 部署，参考构建 dist 本身也包含原始 SWF。任何远程操作前需另行确认发布边界。
