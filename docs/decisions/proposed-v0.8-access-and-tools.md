# Proposal · v0.8 access, construction and diagnostics

Status · WP0 review candidate. [Specification](../specifications/v0.8.md) and [validation record](../validation/v0.8-wp0.md). The WP4 probes must establish geometry, specific target kinds, numerical goals, interruption rules and protection lifetime.

## Preserve access through ordinary factory edits

Configure a connected, unique set of in-bounds protected cells with an entrance on the perimeter and named endpoints. Exclude deposits and terminal. Each endpoint requires a matching machine kind in an orthogonally adjacent tile. Replacement of the same kind restores service regardless of entity ID or orientation. Keep production and sales checks independent. Reject missing machines even on a clear path. Validate static geometry before activation. At runtime flood-fill unoccupied corridor tiles from the entrance, report individual blockers and missing targets, and require every protected cell clear. Recompute after edits and restore. Existing obstructions remain operable and removable. A shared placementError guard rejects all new construction on active protected cells.

## Keep gestures separate and batches atomic

Explicit Belt Run mode preserves ordinary pointer-down placement and drag rotation. Trace orthogonal steps with dominant-axis interpolation, horizontal ties first. Reject repeated and occupied cells. Face each tile toward its successor and continue the last segment at the outlet. Single tiles inherit selected facing. Arrow keys extend from the focused start, Enter commits and Escape cancels. Release outside the board or capture loss cancels. Area Demolish selects a rectangle, excludes the terminal and previews exact refunds and destroyed inventory. Suspend advancement during confirmation, restore previous run state on dismissal and refresh confirmation if selected IDs, refunds or contents change.

Run existing commands against a private candidate in path order or ascending demolition ID order. Publish one state and autosave only after all succeed. Discard failed candidates without consuming IDs or credits. This reuses existing ledger semantics, including rounding per removed entity, at the cost of extra cloning. Benchmark long runs before introducing an optimized reducer.

## Show actual machine evidence

For each active tick record denied fabricators as power requester IDs absent from servedIds. Never infer individual denial from aggregate coverage. A processor uses one productive sample when its cycle advances, including completion. Report productive samples divided by observed active samples for the same stable ID over the last 60 ticks. Mark short histories and display N/A before the first sample. Pauses preserve the last result. Conveyors show moves and stalls separately. Keep diagnostic evidence read-only, validate new fields on restore and test mismatched IDs. Display denial, blocked output, missing input, work and idle in that priority order. Protect cargo and outlet space. Keep placement errors above diagnostics.

For M19 test full coverage with positive demand somewhere in the measured interval and zero unpoweredProcessingTicks throughout. Idle ticks are neutral. A window with no demand fails. Compare this candidate against fresh production, sales and profit checks in WP4 before freezing.
