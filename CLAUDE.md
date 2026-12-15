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
