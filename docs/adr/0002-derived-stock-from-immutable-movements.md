# Stock derived from immutable Movements

A Product's Stock is never stored. It is computed as the sum of its Receipts minus the sum of its Write-offs. Movements are append-only: they are never edited or deleted, and a mistake is corrected by recording an opposite Movement. Quantities are whole positive integers. A Write-off that would take Stock below zero is rejected, and the Stock check and the insert happen in one SQLite transaction so concurrent Write-offs cannot both pass.

We chose this over a stored `quantity` column updated by each Movement because the Movement history is then the single source of truth: Stock cannot drift from it, and nobody can change Stock without leaving a trace. At a small shop's scale, summing Movements per Product is cheap.

## Consequences

- Listing Stock for all Products aggregates over the Movements table on every request. If that becomes slow, add an index on `(productId)` first and a cached quantity only after measuring.
- There is no edit or delete endpoint for Movements, and no separate "correction" Movement type; an opposite Receipt or Write-off with a note is the correction.
- Integer quantities avoid floating-point rounding. Fractional amounts are recorded in a smaller Unit (for example `g` instead of `kg`).
- Minimum Stock and reorder flags are out of scope. They could be added later as an optional Product field without touching Movements.
- Because Products are never deleted and Movements are immutable, the full history of every Product is always available.
