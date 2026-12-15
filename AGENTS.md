# Agent Instructions

## Agent skills

### Issue tracker

GitHub issues. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.

## Boxhead Remake

每次在本仓库开启新对话，先完整阅读 docs/PLAN.md，再读 docs/PROGRESS.md，按当前用户指示和已验证进度继续。收尾时更新进度、测试结果、未验证项和下一步。
保留原始 SWF、反编译资料和参考入口。独立 TypeScript 核心与平台分离。逐帧对照，推测值明确标注，临时测试素材不得冒充完成品。先做单图单人闭环，再处理移动端、联机和扩展。
仅供本地研究。未经明确许可不得上传素材、推送、发布、付费、使用账号凭证或做破坏性操作。

用户已授权每完成一个主要阶段，在验证通过后用简短中文说明功能并 commit、push 到 origin 的 codex/remake 分支。推送前检查暂存内容，不包含新增原版素材、提取产物、凭证和无关改动。不要触发 main 的自动部署。核对远端提交后再报告。

<!-- project-plan-orchestrator:instructions:start -->
## Project Plan Orchestrator

For every delivery change:

1. Read `plan-orchestrator.json`, `PLAN.md`, and a linked work document when one exists or the active policy requires it.
2. When asked to continue, select the highest-priority `Ready` item whose dependencies are `Done`.
3. Use a local claim for strict/shared work when claims are enabled; release it at handoff.
4. Keep delivery and verification separate. Record actual automated or manual evidence before linking it to `Done`.
5. Update only records required by the policy and actual work. Keep durable decisions out of task, bug, and test notes.
6. Update `PLAN.md` last, then run `python .project-plan/planctl.py check --root .` and resolve every error.

Do not mark work `Done` or a local bug `Closed` without linked verification evidence. The guard checks eligibility, not semantic correctness.
<!-- project-plan-orchestrator:instructions:end -->
