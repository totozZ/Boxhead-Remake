# Boxhead-Remake Project Plan

- Updated: 2026-12-16
- Current objective: 异变玩法、角色外观和四人网页内测，详见 [总指令](docs/PLAN.md)、[路线图](docs/ROADMAP.md)、[历史进度](docs/PROGRESS.md)。
- Current work unit: W-017

## Blockers

W-004 已收到第二轮用户反馈，待异地复测。远端已核对包含 W-016。W-017 本地验证通过，真实公网 HTTPS 重置或超时，待不同网络验证。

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
| W-010 | P0 | maintenance | Done | Passed | W-009 | [第二轮联机体验反馈](docs/work/W-010.md) | TR-20261215-017, TR-20261215-018, TR-20261215-019 | — |
| W-011 | P0 | maintenance | Done | Passed | W-010 | [UZI 连发听感](docs/work/W-011.md) | TR-20261215-021, TR-20261216-002, TR-20261216-003 | — |
| W-012 | P0 | feature | Done | Passed | W-011 | [异变与换皮](docs/work/W-012.md) | TR-20261216-005 | — |
| W-013 | P0 | feature | Done | Passed | W-012 | [异变后续波次与外观](docs/work/W-013.md) | TR-20261216-006 | — |
| W-014 | P0 | feature | Done | Passed | W-013 | [超级异变](docs/work/W-014.md) | TR-20261216-011 | — |
| W-015 | P0 | feature | Done | Passed | W-013 | [围城者双技能与抓投备案](docs/work/W-015.md) | TR-20261216-009 | — |
| W-016 | P0 | feature | Done | Passed | W-014 | [解锁顺序与成长节奏](docs/work/W-016.md) | TR-20261216-013 | — |
| W-017 | P0 | feature | Implemented | Partial | W-016 | [外网邀请与输入延迟](docs/work/W-017.md) | TR-20261216-014, TR-20261216-015, TR-20261216-016, TR-20261216-017, TR-20261216-018 | — |
<!-- project-plan-orchestrator:work-items:end -->

## Next action

W-017 待不同网络验证临时域名、HTTPS、WSS 和新邀请入房。W-004 待授权后用同版本网页复测异变四人房，关注第 10 波鼓舞者紫圈交叠、加速压力和外观辨识度。W-015、W-014 本地通过。按 W-016 复测早期放墙、单人第 2 波和多人第 5 波、隔波选卡和后期输出。

## Record index

- `PLAN.md`: compact project facts and work queue.
- [Detailed work records](docs/work/)
- [Decisions](docs/DECISIONS.md)
