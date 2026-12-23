# ADR-0019 — Gate Coverage Honesty (Skip Classification & Context-of-Execution)

**Status:** Accepted · **Date:** 2026-08-09
**Supersedes:** — · **Superseded-by:** —
**Refines:** ADR-0005 (fail closed), ADR-0013 (harness eval-gate), ADR-0017 (trivy scope)

## Context
The shared pre-push gate (`templates/lint/lint-gate.sh`) reports one bit: pass or fail. It reaches
that bit through eleven stages, each of which may decline to run. Until now every decline printed
the same word — `skip` — and every decline counted as a pass.

Two different things wore that word:

- **Not applicable.** `skip oxlint (no JS/TS files)` on a Python repo. The stage had nothing to
  check. Nothing was missed.
- **Could not check.** `skip trivy (not installed)`. The stage had plenty to check and checked
  none of it. Nothing was *verified*.

Collapsing these is a fail-open in the ADR-0005 sense: an absent check became an allow. It is
also, specifically, how a status check that **cannot fail** gets built without anyone deciding to
build one. Measured on 2026-08-09: the first CI run of the seeded workflow reported ✅ having
skipped **all ten** stages — `trivy`/`uv` are absent on a GitHub runner, and `actions-pin.py` /
`redact.py` live in `~/.claude/scripts`, machine state a runner does not have. `repo-protect.sh`
requires exactly that check before merge on public repos, so `fevra-dev/kiln`'s server-side
ruleset was gating merges on a control that could not go red.

**This ADR is mostly consolidation, not new doctrine.** The rule was already accepted twice, and
both times the shared gate was named as the contrast case and left alone:

- **ADR-0013:** *"where the lint-gate self-skips an absent tool to green, the eval MUST error on an
  absent tool/fixture — an absent sensor IS the gap it exists to detect."* Applied to harness-eval.
- **ADR-0017 §Security Considerations:** *"**Scanner-absent fail-open.** The local dev hook MAY
  self-skip when trivy is absent (fast-feedback ergonomics); the CI mirror MUST fail closed
  (ADR-0005)."* Applied to trivy, and only in repos that opt into the register pattern.

Neither ADR binds the shared gate, because ADR-0017 is explicitly per-repo opt-in and "ships no
default machinery." So the rule has been correct and homeless. This ADR gives it a home and
generalizes it from two stages to all of them.

A second force, distinct from skip semantics and the reason this is not merely an amendment: the
same gate runs in **materially different contexts** — a workstation mid-`git push`, a CI runner
post-merge, a freshly `git init`-ed directory with no commits. Six defects were found in one
session and every one was a control correct in the context its author pictured and wrong in one
they had not (write-up: `docs/audits/2026-08-09-controls-and-contexts.md`). Two of the six were
*created by* the fixes for two others, because fixing a context defect generally means moving the
control into a new context. Context-of-execution therefore has to be a named, enumerated property
of the gate rather than an implicit assumption in each stage's condition.

## Decision

1. **Every stage decline MUST be classified.** A stage that declines to run reports exactly one of:
   - **`n/a`** — the repo contains nothing this stage applies to. Passes in every context.
   - **`UNCHECKED`** — the stage applies here, but its tool, script, or data is unavailable, so
     nothing was verified.

   A stage MUST NOT report `n/a` on the grounds that its *tool* is missing, and MUST NOT report
   `UNCHECKED` on the grounds that the *repo* has nothing to check. Conditions that test both at
   once (`no pyproject.toml or bandit absent`) are forbidden — they are unclassifiable by
   construction.

2. **`UNCHECKED` is a failure under `STRICT`.** When `STRICT=1`, any `UNCHECKED` stage fails the
   gate. Locally (`STRICT` unset) it prints a warning and passes, preserving fast feedback on a
   workstation that lacks a tool.

3. **`STRICT` defaults to `1` whenever `CI=true`.** It is not required to be set explicitly. A
   CI job that omits it MUST NOT silently obtain the permissive behavior — a fail-open reachable
   by *omission* is the failure this ADR exists to close. Escaping strictness in CI is possible
   only through rule 10's per-stage waiver list; a global `STRICT=0` under `CI=true` is not an
   available choice.

4. **Exactly one stage is always applicable: `trivy`.** Its ground is **secret scanning** — any
   repository can commit a credential regardless of language, framework, or dependency count.
   Every other stage is conditional on repo content (`oxlint`/`biome` on JS/TS files, `ruff`/
   `bandit` on a Python project marker, `actions-pin` on `.github/`, `redact` on `.audit/`,
   `sigma` on a rules directory, `dependency-cruiser` on its config). "Always applicable" is a
   closed list, and adding to it requires amending this ADR — it is not a judgment made per stage
   at implementation time.

5. **A stale scanner is an `UNCHECKED` scanner.** Under `STRICT`, `trivy` MUST fail when its
   vulnerability database is older than **7 days**, and `--skip-db-update` MUST NOT be used. This
   realizes an ADR-0017 requirement that was specified but never built. A scanner that runs
   against a stale database produces a green that means "no *known-as-of-last-month* findings."

6. **The gate MUST report coverage, not only a verdict.** Its pass line states how many stages
   actually executed, and a pass with **zero** executed stages MUST say so explicitly rather than
   printing an unqualified ✅. A verdict without a denominator cannot be distinguished from a
   vacuous one.

7. **Context-of-execution MUST be explicit.** A stage whose correctness depends on where it runs
   MUST test that context by name rather than assume it. The gate's contexts are enumerated in
   §Contexts below, and that list is the required coverage target for ADR-0013 fixtures. The
   branch guard is the worked example: it is a *pre-push* control, so it MUST NOT fire under
   `CI=true`, where nothing is being pushed and a post-merge runner legitimately sits on `main`.

8. **Vendored harness copies MUST be refreshable and version-stamped.** Any checker copied into a
   repo to make it reachable from CI (`.githooks/actions-pin.py`, `.githooks/redact.py`,
   `.githooks/lint-gate.sh`) is a **managed copy**, not user content. Each MUST carry a version
   stamp, and the seeder MUST provide a refresh path that compares *stamps* — not merely bytes —
   and reports `current` vs `refreshed`. Byte-equality with whatever this workstation happens to
   hold is not an integrity claim. Resolution order is **canonical first**: the gate uses
   `~/.claude/scripts/` when present and falls back to the vendored copy only where it is not
   (i.e. CI), so a workstation always runs the machine-controlled checker.

9. **Applicability MUST be ratcheted against a committed baseline.** The set of stages a repo
   expects to run is recorded in a version-controlled manifest. The gate fails when a stage listed
   there reports `n/a` or `UNCHECKED`. Without this, applicability is derived solely from the tree
   under test: deleting `.semgrep/` or moving `.github/workflows` silently converts a stage from
   *enforcing* to *passing*, and the gate reports ✅ because, read literally, nothing applied. The
   manifest is what makes removing a control a reviewable diff rather than a silent one, and it
   supplies the coverage floor that a bare stage-count does not.

10. **Strictness waivers MUST be narrow, listed, and per-stage.** There is no global off switch in
    CI. A stage that genuinely cannot run there is named individually in an auditable list, in the
    manner of ADR-0017's risk register. A single global `STRICT=0` is forbidden in CI precisely
    because it reproduces the `--no-verify` dynamic ADR-0017 documents: an all-or-nothing control
    pressures the operator into disabling everything to escape one stage.

11. **A stage that runs without data is `UNCHECKED`, not passing.** Executing is not verifying. A
    scanner that completes successfully against an absent or empty database has produced "no
    findings in nothing," and MUST be classified `UNCHECKED` rather than counted as an executed
    stage. Rule 5 governs a *stale* database; this rule governs an *absent* one.

## Contexts
The enumerated worlds this gate runs in. Any change to a stage's conditions is reviewed against
this list; ADR-0013 fixtures target it.

| Context | Distinguishing property |
|---|---|
| Fresh repo | `git init`, **no commits** — `HEAD` is an unborn ref |
| Working repo | commits exist, on a feature branch |
| On the default branch | `main`/`master` checked out |
| Detached HEAD | no symbolic ref — not a branch |
| Full workstation | every gate tool installed |
| Partial workstation | some tools absent |
| CI runner | `CI=true`; no `~/.claude`; tools only if installed by the job |
| Post-merge CI | `CI=true` **and** on the default branch |
| Language-absent repo | e.g. docs-only: configs may exist, matching source files do not |

## Considered Options
- **Classified skips + `STRICT` (chosen)** — preserves workstation ergonomics, closes the CI
  fail-open, and makes coverage legible. Costs one classification decision per stage, which is
  the decision that was being made implicitly and wrongly.
- **Fail on any missing tool, everywhere** — rejected: a gate that is always red is a gate that is
  ignored (ADR-0017's core finding). It would make the local hook unusable on any machine missing
  one tool and would train `--no-verify`, disabling every stage at once.
- **Keep skips permissive; rely on CI installing everything** — rejected: this is exactly the
  posture that produced the vacuous green. It depends on every workflow author remembering to
  install every tool, with silence as the failure mode.
- **Amend ADR-0017 instead of a new ADR** — rejected: 0017 is per-repo opt-in and ships no default
  machinery, so it cannot bind the shared gate; and ADRs are append-only.
- **Redesign the gate execution model** — rejected: the six findings were context defects, not
  architectural ones. Over-engineering the response would add surface without removing a cause.

## Consequences
CI becomes able to fail for a new reason — a missing tool — which will surface as red builds on
any repo whose workflow does not install what its content requires. That is the intended effect
and the point of the ADR, but it means seeding a repo now carries an obligation: the CI job must
install the tools the repo's own content activates. Local ergonomics are unchanged.

Each stage now costs one explicit classification decision, and conditions that conflated repo-state
with tool-state must be split. That is a small, one-time refactor of conditions that were already
wrong.

The always-applicable list (currently `trivy` alone) becomes a governed surface: widening it is an
ADR amendment, not an implementation choice. This is deliberate — it was precisely an ungoverned
implementation-time judgment that this ADR replaces.

Rule 9 adds a file every repo must carry and keep honest. Its cost is real and recurring: a repo
that legitimately drops a language now has a failing gate until the baseline is updated, which is
one more thing to do during a refactor. That friction is the feature — it is exactly the moment
when a silently-disabled control would otherwise go unnoticed — but it is friction, and a baseline
that is regenerated reflexively rather than reviewed provides nothing. The manifest is seeded from
detected content at `macdaddy` time so the common case costs nothing.

Rule 10 means a repo cannot escape a broken stage quickly. Removing the global switch is deliberate
(it was the `--no-verify` path in a new costume), but the narrow waiver must be genuinely easy to
reach or the pressure simply relocates to disabling the workflow. Waivers are expected to be rare
and short-lived; this ADR does not impose ADR-0017's expiry caps on them, which is a gap a later
revision may want to close.

## Security Considerations & Mitigations
Output of `grill-with-threat-model`, 2026-08-09. Ten vectors raised; six changed the decision.

The grill's structural finding is the one worth carrying: every input to the gate's *self-assessment*
— what applies, how strict to be, which checker binary to run, whether the scanner has data — was
read from surfaces the checked-out repository or its runner controls. The decision hardened what the
gate does once it acts and left the decision *to* act sourced from untrusted ground.

**Closed by the decision:**
- **Applicability is attacker-controlled.** Deleting `.semgrep/`, dropping `pyproject.toml`, or
  relocating `.github/workflows` converts a stage to `n/a`, which rule 1 passes in every context.
  A PR framed as "consolidating rules" disables a control permanently, and no later run differs
  from the previous green → **rule 9**: a committed applicability baseline; a listed stage that
  reports `n/a` fails the gate. Removing a control becomes a reviewable diff.
- **No coverage floor above zero.** Rule 6's tripwire fires only at exactly zero executed stages,
  so a collapse from 5-of-11 to 1-of-11 is an unqualified ✅ → same **rule 9**: the baseline *is*
  the floor, and it is per-repo rather than a global constant that would be wrong everywhere.
- **Global `STRICT=0` as an escape hatch.** One flaky tool in CI pressures the author into
  disabling strictness for every stage including trivy — ADR-0017's `--no-verify` dynamic with a
  new name → **rule 10**: per-stage, listed waivers; no global off switch in CI.
- **A scan that runs with no data is not a skip.** A trivy invocation whose DB download fails but
  which exits 0 has *run*, so the binary classification never engages and the always-applicable
  stage — the one guarantee this ADR makes — reports "zero findings in an empty database" →
  **rule 11**: executing is not verifying; absent data is `UNCHECKED`.
- **`--refresh` propagates whatever the workstation holds.** `current` meant byte-identical to this
  machine's copy, which may itself be stale or modified; two machines on different revisions each
  report `current` → **rule 8**: version stamps compared instead of bytes.
- **Vendored checker preferred over canonical.** Preferring `.githooks/` put a repo-writable
  artifact ahead of the machine-controlled one *on the workstation too*, where no such tradeoff was
  needed → **rule 8**: canonical first, vendored only as the CI fallback.
- **Rule 7 enforced by a promise of future tests.** The ADR's most novel rule deferred to ADR-0013
  fixtures that did not exist — the same posture that produced the six defects it cites → the
  environment fixtures are a **precondition of Accepted**, not follow-up work. See §Enforcement.

**Rejected as a finding — the premise does not hold:**
- **"Disabling the branch guard in CI removed the last direct-push detector on private repos."**
  Examined and rejected. The guard fired on *every* run on the default branch, including legitimate
  post-merge runs of PRs that had gone through review. It never distinguished a direct push from a
  merge, so its true-positive rate against the violation in question was zero and its false-positive
  rate was total. Removing it lost no detection capability; it removed an alarm that fired
  identically whether or not the thing it named had happened. Detecting direct-to-`main` genuinely
  requires inspecting the *push event*, not the checked-out branch, and that is not in this ADR's
  scope. The underlying exposure on private repos is real, unchanged by this ADR, and already
  recorded in ADR-0018 as its largest open hole.

**Accepted residual risk — documented, not solved:**
- **`CI` is author-controlled.** Rule 3 closes fail-open-by-omission; a workflow author can still
  set `CI: "false"` and reach the permissive path by commission. This cannot be closed from inside
  a script the same person edits. It is bounded by rule 9 (the baseline still fails on missing
  coverage) and by `CODEOWNERS` on `/.github/workflows/`, and it is a reviewable diff — but on a
  solo repo whose ruleset sets `required_approving_review_count: 0`, no approval is mechanically
  required. The residual is the workflow file itself.
- **CI executes repo-controlled code, inherently.** The job runs `bash .githooks/lint-gate.sh` from
  the tree; vendoring the checkers alongside it adds no execution surface that the gate script did
  not already have. Self-checking CI is structurally limited: a contributor who can modify the gate
  can neuter it. This is why the control against *untrusted* contributions is review plus branch
  protection, not the gate — the gate assumes a trusted tree and says so here rather than implying
  otherwise.
- **Trivy DB freshness is read from local state.** The timestamp lives on a filesystem that build
  steps can touch. Bounded in CI by ephemeral runners and the `--skip-db-update` prohibition;
  unbounded locally, where the gate is advisory anyway (ADR-0017 §Local-advisory enforcement).
- **The baseline manifest is as trustworthy as its diff.** Rule 9 converts silent removal into a
  visible edit; it does not prevent the edit. That is the intended ceiling — the manifest is a
  ratchet, not an authority.

## Enforcement
`lint-gate.sh` enforces rules 1–7, 9, 10, and 11 on itself at runtime. Classification is
*structural*, not conventional: `skip_na` and `skip_tool` are the only two decline paths a stage
can take, `skip_tool` consults `STRICT`, and rule 9's baseline check runs after all stages report.
Rule 8 is enforced by `macdaddy.sh --refresh` comparing version stamps.

**Environment fixtures are a precondition of `Accepted`, not follow-up work.** This is the direct
consequence of grill vector 10: an ADR whose newest rule is enforced by tests that do not exist yet
carries the same posture that produced the six defects it cites. The ADR-0013 corpus gains, in the
same change that implements the rules:

| Fixture | Rule it holds | Defect it would have caught |
|---|---|---|
| repo with a branch but **no commits** | 7 (contexts) | branch guard fail-open on unborn HEAD |
| **`PATH`/`HOME` stripped** shell | 2, 8 | vacuous CI green; vendored-script resolution |
| **`CI=true`** run on the default branch | 3, 7 | branch guard firing on a runner |
| configs present, **no matching source** | 1 | biome firing on a repo with no JavaScript |
| baseline lists a stage the tree has removed | 9 | silent control removal |

All 88 existing tests passed while all six defects were live, because the corpus tests checker
*inputs* and never constructs an *environment*. That gap is the specific thing these fixtures close.

## Output Schema Impact
**Schema Change Type:** none

## Semantic Drift Assessment
The gate's exit code keeps its type and meaning (0 = pass, non-zero = fail), but its *pass* becomes
strictly stronger under `STRICT`: it now asserts "everything applicable was checked," where before
it asserted only "nothing that ran objected." Consumers that treat a green gate as evidence of
coverage were previously wrong and are now correct; no consumer breaks. The human-readable pass
line gains a stage count — additive, and no tool parses it today.
