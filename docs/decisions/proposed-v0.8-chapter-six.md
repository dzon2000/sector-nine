# Proposed v0.8 Chapter VI mission and corridor rules

**Status:** Proposal only; not frozen or authorized for production implementation. Prepared for Product Owner review after WP4 paid-feasibility probes.
**Authority:** v0.8 scope; WP4 test-only authorization. Any values below require explicit Product Owner approval before WP5.

## Candidate access geometry

Use a west-edge service corridor on the 12×12 board with entrance and protected cells `(0,11)`, `(0,10)`, `(0,9)`, `(0,8)`. The terminal and fixed deposits remain unchanged. `(0,8)` is the candidate service endpoint for the existing assembler at `(1,8)`. A test-only probe against paid Independent and Corporate post-M17 replays finds this path clear and the target adjacent on both routes. A second candidate path through occupied `(1,8)` is blocked at activation. A geometry with a missing path cell and a diagonal-only join is rejected by the existing validator.

This candidate gives the existing assembler a service interface without requiring a machine move. The probe does not establish a full corridor network for every designated target, all protected-cell branches, valid-facing semantics, or a proposed layout's construction cost. Those questions must be resolved before freezing geometry.

## Candidate mission measurements

Candidate only: use disjoint 30-full-active-tick blocks, count physical per-tick gear/circuit production and terminal sales independently, and require each quantity to be at least 5 gear and 6 circuit in M18; at least 9 gear and 7 circuit in M19; and independently validate equivalent fresh quantities in ordered M20 stages. Candidate M19 should additionally require complete power coverage and positive operating profit over the same block, using operating revenue and cost events in integer cents while excluding capital expenditure. Candidate M20 ordering is gear make-and-sell, then circuit make-and-sell, then stable-power/access qualification. Completion tick belongs to the stage it completes; next stage starts measurement on the following active tick.

Candidate interruption policy: access loss or a power-coverage/profit failure invalidates the current qualification block and resets the current M20 stage's evidence. Pause, absence and save/restore do not advance evidence. Stage-local physical events prevent earlier-stage stockpiles from satisfying later production requirements. Archive once on M20 completion and return to free play.

These are hypotheses, not approved rules. Existing WP4 evidence reuses the ADR-0009 30-tick blocks, event counters, and accounting invariants; it has not yet demonstrated that the M18, M19 and M20 thresholds produce distinct decisions on both paid routes. Before freeze, the probe must report route/layout tick traces, stage-local totals, terminal sales, power coverage, operating profit, capital/refunds, minimum cash, access transitions and save/restore parity. If either route coasts through M18–M20 unchanged, or a proposed adaptation depends on excessive rebuilding or credit waiting, revise and re-probe.

## Alternatives and tradeoffs

- A corridor near the occupied western gear lane creates a visible clear-and-reroute challenge but risks requiring deletion of productive conveyor infrastructure and route-specific rebuilding.
- The clear west-edge candidate proves prepared-layout eligibility but may not create enough meaningful pressure by itself.
- Reusing the Chapter V 30-tick evidence cadence minimizes measurement complexity; longer windows may reduce sensitivity to transient failures but increase waiting without necessarily creating a layout decision.
- Requiring access continuously versus checking only at qualification boundaries changes whether temporary access loss resets progress. Continuous invalidation is the current proposal, pending explicit paid recovery and reload probes.

## Freeze gate

No production mission rules, economy constants, checkpoint schema, mission code, or human acceptance criteria change under this proposal. Product Owner must approve corridor coordinates/endpoint policy, all thresholds and units, window semantics, M20 stage/reset policy, archive behavior, and the WP5 boundary before implementation.
