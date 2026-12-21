# Proposed v0.8 Chapter VI mission and corridor rules

**Status:** Proposal only; not frozen or authorized for production implementation. Prepared for Product Owner review after WP4 paid-feasibility probes.
**Authority:** v0.8 scope; WP4 test-only authorization. Any values below require explicit Product Owner approval before WP5.

## Candidate access geometry

Use a west-edge service corridor on the 12×12 board with entrance and protected cells `(0,11)`, `(0,10)`, `(0,9)`, `(0,8)`. The terminal and fixed deposits remain unchanged. `(0,8)` is the candidate service endpoint for the existing assembler at `(1,8)`. A test-only probe against paid Independent and Corporate post-M17 replays finds this path clear and the target adjacent on both routes. A second candidate path through occupied `(1,8)` is blocked at activation. A geometry with a missing path cell and a diagonal-only join is rejected by the existing validator.

This candidate gives the existing assembler a service interface without requiring a machine move. A second candidate corridor runs `(0,11),(0,10),(0,9),(0,8),(0,7),(0,6),(1,6)` to the assembler at `(2,6)`. Both paid routes begin with a conveyor on `(1,6)`, so the route is blocked. Demolishing that conveyor under current rules refunds 375 cents and makes the endpoint accessible. This removal may disrupt production; its operating consequence and recovery plan must be measured before adopting this mission geometry. The probes do not establish all protected branches, facing semantics, or that a route across every target is affordable.

## Candidate mission measurements

Candidate only: use disjoint 30-full-active-tick blocks, count physical per-tick gear/circuit production and terminal sales independently, and require each quantity to be at least 5 gear and 6 circuit in M18; at least 9 gear and 7 circuit in M19; and independently validate fresh stage-local quantities in ordered M20 stages. Candidate M19 should additionally require complete power coverage and at least 30,000 cents operating profit over the same block, using operating revenue and cost events in integer cents while excluding capital expenditure. Candidate M20 ordering is gear make-and-sell, then circuit make-and-sell, then stable-power/access qualification. Completion tick belongs to the stage it completes; next stage starts measurement on the following active tick.

In the paid 90-tick probe, unchanged/mixed layouts pass the low M18 item floors in all three measured blocks. Converting the advanced furnace at `(3,4)` to an assembler costs 13,000 cents and refunds 13,500 cents; it enables later 9-gear stage-local blocks, but the first block misses gear sales and the profit floor. This makes the 9-gear plus 30,000-cent candidate distinguish an adaptation after a disjoint block. M18's 5-gear/6-circuit candidate is already satisfied by the prepared layouts, so it does not create an access or operating challenge on these traces. This is measured evidence, not proof that the adaptation is desirable.

Candidate interruption policy: access loss or a power-coverage/profit failure invalidates the current qualification block and resets the current M20 stage's evidence. Pause, absence and save/restore do not advance evidence. Stage-local physical events prevent earlier-stage stockpiles from satisfying later production requirements. Archive once on M20 completion and return to free play.

These are hypotheses, not approved rules. The probe reuses ADR-0009's 30-tick cadence and verifies event-derived counters, integer-cent ledger deltas, material conservation, save continuation and 1×/2× parity. Both reference routes coast through provisional M18 quantities and remain fully powered and profitable. The branch conversion creates a measurable later gear/sales decision. A test-only shadow block now rejects an access-invalidated block and accepts the next disjoint block after legal corridor restoration, but persistent mission stage reset is still WP5 work. Generator removal exercises power failure and recovery, but it does not isolate a profit-only fault. No legal physical command sequence has been measured that reduces operating profit while keeping all item, sales, and power criteria satisfied; the cost-only oracle perturbation remains synthetic. The `(1,6)` route has obstruction and legal demolition/refund evidence but no 90-tick post-demolition production/rebuild trace. Resolve remaining candidate-evidence gaps before freeze.

Bounded follow-up found all three fixed iron deposits and both coal deposits occupied on the paid checkpoints. A closed conveyor loop cannot provide recurring transfer costs because deterministic transfer resolution rejects cyclic dependencies. An unconnected extra processor has no operating cost, while a fed extra consumer would require branching an existing required-material route; no legal branch preserving candidate gear/circuit sales and full power was established. These findings do not prove that every more elaborate route is impossible. AC08 remains **NOT PROVEN** for a physically isolated profit-only fault. The Product Owner should decide whether that isolation is necessary for evaluating the proposed profit floor, given the measured compound sales/profit and power/profit failures and the explicitly synthetic oracle sensitivity control.

## Alternatives and tradeoffs

- The `(1,6)` candidate requires demolition of a productive conveyor on both paid routes and refunds 375 cents; it may create more friction than the clear west-edge candidate.
- The clear west-edge candidate proves prepared-layout eligibility but may not create enough meaningful pressure by itself.
- Reusing the Chapter V 30-tick evidence cadence minimizes measurement complexity; longer windows may reduce sensitivity to transient failures but increase waiting without necessarily creating a layout decision.
- Requiring access continuously versus checking only at qualification boundaries changes whether temporary access loss resets progress. Continuous invalidation remains a proposal; a shadow access mask is needed to verify failed-block and later recovery semantics.

## Freeze gate

No production mission rules, economy constants, checkpoint schema, mission code, or human acceptance criteria change under this proposal. Product Owner must approve corridor coordinates/endpoint policy, all thresholds and units, window semantics, M20 stage/reset policy, archive behavior, and the WP5 boundary before implementation.
