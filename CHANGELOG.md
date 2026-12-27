# Changelog

## 0.4.0 — 2026-12-27

DSH 0.4.0-rc.1 compatibility.

- `engines.dsh` and the DSH peer dependency now accept `^0.3.0-rc.2 || ^0.4.0-rc.1`: the manifest
  supports both the DSH 0.3 line and DSH 0.4.0-rc.1.
- Checked against the DSH 0.4 upgrade guides: the `tools/post-execute` waterfall signature,
  `ctx.get('spillStore').saveText` input, projection registration and the
  `conversation.input.right` / `shell.overlay` client slots are unchanged. No runtime code changes
  were needed.
- 56 unit tests green.

## 0.3.0 — 2026-12-17

DSH 0.3.0-rc.2 compatibility and recoverable, configurable budgeting.

- **Recoverable digests**: each recent digest records a bounded spill `locator` extracted from
  the exact retention notice (empty when unavailable, never guessed). The panel now shows the
  original size, savings percentage, preview size and path, with a copy-path action; when no
  path exists it shows a re-run hint.
- **Top commands**: a recent-ranked aggregation over the last 24 digests, labelled as such.
- **Policy controls**: `exemptCommands` (normalised command prefixes, capped at 64 × 512 chars)
  and `minSavingRatio` (0–0.95, measured against the final preview including its notice).
  `/budget report` prints both.
- **Current contracts**: `engines.dsh` and DSH peer dependencies target `^0.3.0-rc.2`; the
  projection registration result is explicitly observed through `Promise.resolve`; the view
  factory keeps its reference when only the host-side call ledger changes.
- **Projection v2**: the projection state version moves from 1 to 2 to carry locators. Old
  checkpoints re-fold from the session log; no session event is added or rewritten.
- **Tests**: current thenable registration, spill-notice/locator parsing, reference stability,
  exempt prefixes, saving ratio, policy report, theme-token/manifest compatibility and the
  client helpers. 56 unit tests.

## 0.2.2 — 2026-11-26

Docs-only release, so the package page on npm says what is true.

- Install section points at the npm package (`dsh plugin add dsh-output-budget`), with the release tarball as
  the way to pin one exact build.
- Drops the stale "host-only, no client bundle" line: 0.2.x ships the composer chip and the budget panel.
- Adds the plugin-market submission body ([docs/pr-body.md](docs/pr-body.md)).

## 0.2.1 — 2026-11-26

- Per-shape table (runs, saved bytes, share) replaces the inline legend; the sparkline is a compact
  right-aligned histogram.
- The chip lives in `conversation.input.right`, beside the other composer tooling.
- Slot entries are wrapped in an error boundary, so a render fault degrades to a plain pill instead of
  blanking the entry.

## 0.2.0 — 2026-11-26

Browser half, styled after the harness's own dashboard panels.

- **Composer chip**: shows the session's saved tokens and opens the panel.
- **Budget panel** in `shell.overlay`: KPI band (saved / rewrites / compression), per-shape stacked
  bar with legend and a sparkline, and the last digests with their command, saved ratio and byte
  reduction. Root-scoped so the docked composer cannot clip it.
- **`outputBudget` session projection**: the numbers are folded from committed `tool/call` and
  `tool/result` events, so they survive fork/replay and need no RPC or polling.
- Dependency-free projection schemas: the Host half still ships no runtime dependency.
- `inject` now declares `sessionProjections`.

## 0.1.0 — 2026-11-25

First release.

- Shape-aware digests for `git status`, `git log`, `git diff`/`show`, `ls`/`find`/`tree`, `grep`/`rg`
  output, package-manager installs, and a generic shell cleanup (ANSI, progress frames, repeated lines,
  head/tail windows, error windows).
- Full text is stored through the harness spill store; the preview carries the omitted byte count and the
  locator, using the harness retention wording so the Web UI keeps its spill affordance.
- Failure passthrough: `isError`, non-zero exit codes, signals, timeouts, and sandbox denials are never
  rewritten. `read` is never rewritten.
- `/budget` command: per-process report and a runtime `on`/`off`/`dry-run` switch for A/B.
- `scripts/ab.mjs`: offline replay that fails when a failure line would be lost.
- 36 unit tests, including the Cordis glue (waterfall + `/budget`).
