# Boxhead-Remake Project Plan

- Updated: 2026-12-15
- Current objective: 四人网页合作与本机开服，详见 [总指令](docs/PLAN.md)、[路线图](docs/ROADMAP.md)、[历史进度](docs/PROGRESS.md)。
- Current work unit: W-003

## Blockers

None.

## Work queue

<!-- project-plan-orchestrator:work-items:start -->
| ID | Priority | Type | Delivery | Verification | Dependencies | Detail | Tests | Bugs |
|---|---|---|---|---|---|---|---|---|
| W-001 | P0 | maintenance | Done | Passed | — | [Adopt the existing project plan](docs/work/W-001-adopt-project-plan.md) | TR-20261215-001 | — |
| W-002 | P0 | feature | Done | Passed | W-001 | [网页合作 2～4 人](docs/work/W-002.md) | TR-20261215-002 | — |
| W-003 | P0 | feature | Ready | NotRun | W-002 | [一键本机开服](docs/work/W-003.md) | — | — |
| W-004 | P0 | feature | Backlog | NotRun | W-003 | [外网与朋友内测](docs/work/W-004.md) | — | — |
<!-- project-plan-orchestrator:work-items:end -->

## Next action

一键启动独立服务并验证停止。

## Record index

- `PLAN.md`: compact project facts and work queue.
- [Detailed work records](docs/work/)
- [Decisions](docs/DECISIONS.md)
