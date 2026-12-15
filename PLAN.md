# Boxhead-Remake Project Plan

- Updated: 2026-12-15
- Current objective: 四人网页合作与本机开服，详见 [总指令](docs/PLAN.md)、[路线图](docs/ROADMAP.md)、[历史进度](docs/PROGRESS.md)。
- Current work unit: W-004

## Blockers

W-004 已收到首轮用户反馈，待异地复测。GitHub 拒绝无凭证推送，远端 a518b53。未授权使用账号凭证。

## Work queue

<!-- project-plan-orchestrator:work-items:start -->
| ID | Priority | Type | Delivery | Verification | Dependencies | Detail | Tests | Bugs |
|---|---|---|---|---|---|---|---|---|
| W-001 | P0 | maintenance | Done | Passed | — | [Adopt the existing project plan](docs/work/W-001-adopt-project-plan.md) | TR-20261215-001 | — |
| W-002 | P0 | feature | Done | Passed | W-001 | [网页合作 2～4 人](docs/work/W-002.md) | TR-20261215-002 | — |
| W-003 | P0 | feature | Done | Passed | W-002 | [一键本机开服](docs/work/W-003.md) | TR-20261215-005 | — |
| W-004 | P0 | feature | InProgress | Partial | W-003 | [外网与朋友内测](docs/work/W-004.md) | TR-20261215-013, TR-20261215-016 | — |
| W-005 | P0 | feature | Done | Passed | W-003 | [多人房减员续局](docs/work/W-005.md) | TR-20261215-007 | — |
| W-006 | P0 | feature | Done | Passed | W-003 | [网页联机加载优化](docs/work/W-006.md) | TR-20261215-008 | — |
| W-007 | P0 | feature | Done | Passed | W-006 | [多浏览器共同入房](docs/work/W-007.md) | TR-20261215-011 | — |
| W-008 | P1 | feature | Done | Passed | W-007 | [内测反馈复制](docs/work/W-008.md) | TR-20261215-012 | — |
| W-009 | P0 | feature | Done | Passed | W-008 | [首轮联机反馈修正](docs/work/W-009.md) | TR-20261215-014, TR-20261215-015 | — |
<!-- project-plan-orchestrator:work-items:end -->

## Next action

异地实机复验房主直连与朋友 HTTPS 邀请，对比两端延迟并检查 Safari 横屏连点和音效。另需凭证使用授权才能推送已验证的本地提交。

## Record index

- `PLAN.md`: compact project facts and work queue.
- [Detailed work records](docs/work/)
- [Decisions](docs/DECISIONS.md)
