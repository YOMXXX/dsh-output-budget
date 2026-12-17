# dsh-output-budget

[English](README.md) | [中文](README.zh.md)

Shape-aware tool-output budgeting for [DeepSeek Harness](https://www.deepseek.com/harness/).

Every tool result is inspected once — after the tool ran, before it reaches the model. Noisy shapes are
rewritten into a denser preview, the full text is stored through the harness spill store, and the model
gets an explicit recoverability notice. **Errors keep every byte.**

```
$ git log --oneline -80
517963bc6 fix(resume): keep newlines and lists in a table sample
…
36e925902 Merge branch 'feature/setting-tag-20261013' into 'master'
[... +50 more commits ...]

(Omitted 3301 bytes. Full formatted result stored at: /…/session-…/06aca161290b-bash.txt. Use read with offset/limit, or grep this path to search within it.)
```

## What it does

| Shape | Trigger | Rewrite |
|---|---|---|
| `git-status` | `git status` (long or porcelain) | drops advice rows, caps each file group, keeps conflicts |
| `git-log` | `git log`, `git log --oneline -n` | 30 commits + remainder marker |
| `git-diff` | `git diff`, `git show` | per-file `+a/-b` stats, hunk headers, 6 lines per hunk |
| `listing` | `ls`, `find`, `tree`, `fd`, `du` | 100 entries + remainder marker |
| `search` | `grep`, `rg`, or the `grep` tool | matches grouped by file with counts |
| `package` | `pnpm/npm/yarn/bun install|add|ci` | warnings + errors + tail |
| `bash` | any other shell call | ANSI/progress-frame cleanup, repeated-line folding, head 40 + tail 40, error windows |

A rewrite only happens when the result is at least `minChars` long, the preview including its
recovery notice is strictly smaller, the result is not already a preview, the command is not
covered by `exemptCommands`, and the final preview meets `minSavingRatio`. Defaults preserve the
previous behaviour.

## In the app

A compact chip sits in the composer tool row and shows how much this session has saved; clicking it
opens the budget panel:

- KPI band: saved bytes/tokens, rewrites and compression.
- Per-shape stacked bar with a runs/saved/share table and a compact sparkline.
- **Top commands (recent)** aggregated from the last 24 digests, ranked by saved bytes.
- **Recent digests** with the exact command, original size, savings percentage, preview size and
  the current full-text path. Each path has a copy button; when no spill path exists (for example
  `spill: false`), the row says to re-run the command instead.

The chip and panel read one session projection, so they update on every committed tool result
without polling. The projection returns the previous view reference when only the host-side call
ledger changed, avoiding unchanged client pushes.

## What it never does

- **Never rewrites a failure.** `isError`, a non-zero exit code, a signal, a timeout, or a sandbox denial
  keeps the result byte for byte.
- **Never rewrites `read`.** Lines the model asked for are the lines it gets.
- **Never overwrites a structured value.** Only the model-facing text content of an accepted result
  is replaced; an existing `value` keeps the decision untouched.
- **Never edits your command.** There is no pre-execute rewrite.
- **Never hides output.** Every rewrite carries the omitted byte count and a locator; the harness UI still
  recognises the notice as a spill preview.

## Install

In DSH: **Plugins → Add plugin →** search `dsh-output-budget` → **Install**, then enable it.

From the CLI:

```sh
dsh plugin --profile <profile> add dsh-output-budget
```

To pin one exact build instead of tracking `latest`, install the tarball attached to a release:

```sh
dsh plugin --profile <profile> add \
  https://github.com/YOMXXX/dsh-output-budget/releases/download/v0.3.0/dsh-output-budget-0.3.0.tgz
```

Nothing is compiled and nothing is downloaded at runtime: the package is plain ESM, with no build step, no
external binary and no network access.

## Configuration

Patch the row in your profile's `cordis.patch.yml`:

```yaml
- id: dsh-output-budget
  name: dsh-output-budget
  config:
    mode: dry-run
    maxContentChars: 6000
```

| Key | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Master switch; `false` restores results byte for byte |
| `mode` | `apply` | `apply` rewrites, `dry-run` only measures, `off` does nothing |
| `maxContentChars` | `6000` | Target preview size (≈4 characters per token) |
| `minChars` | `1200` | Results shorter than this are never inspected |
| `spill` | `true` | Store the full text through the harness spill store |
| `digestBashGeneric` | `true` | Generic shell cleanup |
| `digestListing` | `true` | `ls`/`find`/`tree` capping |
| `digestGit` | `true` | `git status`/`log`/`diff` |
| `digestSearch` | `true` | Group many matches by file |
| `digestPackage` | `true` | Package-manager warnings and errors |
| `digestTest` | `false` | Test-runner output, off by default |
| `exemptCommands` | `[]` | Command prefixes to leave untouched. `cd ... &&`, `FOO=1` and similar wrappers are normalised before matching; empty entries are ignored, at most 64 entries of up to 512 characters |
| `minSavingRatio` | `0` | Require the final preview (including recovery notice) to save at least this fraction of the original bytes, clamped to 0–0.95 |

Start with `mode: dry-run` if you want to see the numbers before anything is rewritten.

## The `/budget` command

Type `/budget` in a session to print what this process has inspected and saved:

```
output-budget (this process)
inspected 41 result(s), rewrote 33
saved 812,441 chars (~203,110 tokens)
  session-…  33/41 rewritten, saved 812,441 chars [git-log 212,004, search 402,110, bash 198,327]
mode: apply · maxContentChars: 6000 · minChars: 1200 · spill: true · exemptCommands: 0 · minSavingRatio: 0
```

`/budget dry-run`, `/budget on`, `/budget off`, `/budget apply` and `/budget reset` change the
running process, so you can A/B without editing a patch file; an edit to the patch layer is what
survives a restart. The report also shows the current `exemptCommands` count and `minSavingRatio`.

## Offline report

`scripts/ab.mjs` replays recorded outputs and fails when a failure line would be lost:

```sh
node scripts/ab.mjs records.jsonl   # {"command":"git status","output":"…"}
```

## Known limitations

- The digest is a **heuristic**, not a parser: unusual command dialects may fall back to the generic
  shape, which is safe but less aggressive.
- `digestTest` is off by default because test runners differ widely; enable it per project.
- Previews are plain text: a rewritten result no longer renders as a rich terminal card in the Web UI.
  The UI still shows the spill affordance for the full text.
- Only text results are inspected; image-bearing results pass through untouched.
- Saved text lives in the session spill directory managed by the harness, so retention follows the
  harness's own spill policy. When `spill` is off, the panel shows a re-run hint instead of a path.
- The panel's Top commands view summarises the latest 24 digests only, not all history.
- Upgrading from 0.2.x bumps the `outputBudget` projection state version to 2 (it now carries
  bounded locators for recovery). Old checkpoints are discarded and re-folded from the log; the
  session log itself is not changed.

## Development

```sh
npm test             # 56 unit tests
npm run pack:check   # npm pack --dry-run
node scripts/ab.mjs records.jsonl
```

## Compatibility

- DSH `^0.3.0-rc.2` (targeted and verified on `0.3.0-rc.2`).
- DSH peer dependencies are also `^0.3.0-rc.2`; no runtime dependency is added.
- The manifest targets DSH 0.3 only; DSH 0.2.x is no longer supported.

## License

MIT
