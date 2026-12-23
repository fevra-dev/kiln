# ADR-0018 — CI Supply-Chain Hardening (Actions Pinning & Workflow Least-Privilege)

**Status:** Accepted · **Date:** 2026-08-09
**Supersedes:** — · **Superseded-by:** —
**Refines:** ADR-0001 (zero-trust dependencies)

## Context
ADR-0001 requires exact-pinned dependencies with a supply-chain justification, but its enforcement
(`trivy fs`, dependency manifests) never reaches `.github/workflows/`. A GitHub Actions step is a
dependency with more privilege than most packages: it executes inside the job, sees `GITHUB_TOKEN`,
and can read whatever the job's `permissions:` grant. A tag reference (`actions/checkout@v4`) is
**mutable** — the upstream owner, or anyone who compromises that account, can repoint the tag at new
code that runs on the next push with no diff in this repo.

`tj-actions/changed-files` (CVE-2025-30066) is the reference case: on 14–15 March 2025 an attacker
retroactively repointed **every tag from v1 through v45.0.7** at a single malicious commit
(`0e58ed8`) that dumped runner-process memory — access keys, PATs, npm tokens, private RSA keys —
into workflow logs, which are publicly readable on public repos. Roughly **23,000 repositories**
consumed it. Consumers pinned to a commit SHA were unaffected, because the retag could not move
their reference. CISA's advisory pairs it with a second compromise the same week,
`reviewdog/action-setup@v1` (CVE-2025-30154), which is the argument against treating any single
publisher as trusted.

Measured at adoption across the fevra-dev portfolio: **0 of ~120** action references were SHA-pinned,
and **9 of 19** workflow files declared a `permissions:` block — the remaining 10 ran with the
repository-default token scope.

## Decision
1. Every `uses:` reference MUST be pinned to a full 40-character commit SHA, with the human-readable
   tag preserved in a trailing comment:

       uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262  # v4.2.2

2. Every workflow MUST declare a **top-level** `permissions:` block (column 0). A job-level block
   alone is insufficient — it leaves every *other* job at the repository default.
3. `permissions: write-all` is forbidden. Start from `contents: read` and widen per-job.
4. `pull_request_target` is forbidden without an explicit, reviewed waiver comment
   (`# adr-0018: allow-pull-request-target — <reason>`) on the trigger line.
5. Composite actions under `.github/actions/**/action.yml` are in scope for rule 1 — a local action
   is exempt from being pinned itself, but its *contents* are not exempt from pinning what they call.
6. Long-lived cloud credentials MUST NOT be stored as Actions secrets where the provider supports
   OIDC federation.

Exempt from rule 1: local refs (`uses: ./...`) and container refs (`uses: docker://...`), which are
pinned by repo contents and image digest respectively.

## Considered Options
- **SHA pinning + top-level least-privilege + trigger control, enforced by a pre-push checker (chosen)** —
  closes the mutable-ref vector deterministically, verifiable offline, reuses the existing gate.
- **Presence-only `permissions:` check** — rejected after adversarial review: satisfied by
  `permissions: write-all`, and by one job out of five declaring a block. It certifies the exact
  configuration it claims to prevent.
- **Tag pinning + Dependabot** — rejected: Dependabot updates the tag *after* a malicious retag has
  already run in CI. A freshness tool, not a supply-chain control.
- **Allowlist of trusted publishers (`actions/*`, `github/*`)** — rejected: `reviewdog` was trusted
  the week it was compromised, and an allowlist is a judgment the gate cannot verify.
- **Full SLSA provenance + cosign signing** — rejected *for now*: correct direction, but it presumes
  the pinned baseline that does not yet exist. Revisit once this ADR holds.

## Consequences
Diffs get noisier and updating an action requires re-resolving the SHA (`actions-pin.py --fix`).
In exchange, a compromised upstream action cannot silently enter a build, and the blast radius of any
action that does run is bounded by an explicit grant. Retrofit is forward-only. Rule 4 will require a
waiver on any repo legitimately using `pull_request_target`; that is intended — the waiver is the
review.

## Security Considerations & Mitigations
Output of `grill-with-threat-model`, 2026-08-09. Ten vectors were raised; five changed the decision.

**Closed by the decision:**
- **Presence-not-privilege bypass** (`permissions: write-all`, or one job of five declaring a block)
  → rules 2 + 3: top-level block required at column 0, `write-all` rejected outright. **PIN002/PIN003.**
- **Local-action indirection** — `uses: ./.github/actions/setup` is exempt, but that composite's
  `action.yml` could call `actions/checkout@main` and never be scanned → rule 5 puts
  `.github/actions/**/action.yml` in scope. **PIN001.**
- **`pull_request_target` privesc** — a fully pinned, `contents: read` workflow is still exploitable
  if it checks out and builds attacker-authored PR head with the base repo's secrets → rule 4
  requires an explicit waiver. **PIN004.**
- **False positives inside `run:` blocks** — a `uses:` string in a heredoc matching as a step key
  would produce unfixable failures on a *pre-push* gate, which is exactly what trains `--no-verify`
  (the ADR-0017 failure mode) → the checker tracks block scalars (`run: |`, `run: >`) and skips
  their contents.
- **Unverified tag comment / `--fix` laundering a pre-compromised tag** — `--fix` faithfully pins
  whatever a tag currently points at, and no human evaluates a 40-hex diff → `--verify` (network,
  opt-in, deliberately **not** in the pre-push gate) re-resolves each `# tag` comment and fails if it
  disagrees with the pinned SHA. This catches both a lying comment and a post-hoc retag.

**Accepted residual risk — documented, not solved:**
- **SHA shape ≠ provenance.** `[0-9a-f]{40}` does not prove the commit exists or belongs to the
  canonical repo; GitHub serves commits from anywhere in a fork network under the parent's path. An
  attacker-fork SHA passes PIN001 while looking maximally rigorous. `--verify` narrows this (it
  resolves the canonical repo's tag) but does not close it offline.
- **Reusable-workflow callees.** `uses: org/repo/.github/workflows/build.yml@<sha>` pins the entry
  point; the called workflow's own steps live in another repo and are unreachable to an offline
  checker.
- **Non-CLI write paths.** The gate fires on `git push`. The GitHub web editor and `gh api` content
  writes never touch it. On public repos the required status check catches this at merge; on private
  repos, where server-side protection is unavailable on this account's plan (verified 2026-08-09:
  rulesets and classic branch protection both return HTTP 403 "Upgrade to GitHub Pro or make this
  repository public"), there is no compensating control. This is the largest open hole in the ADR.
- **`permissions:` does not scope stored PATs.** A job with `contents: read` consuming a
  `secrets.GH_PAT` has whatever scope that PAT was minted with. PIN002 must not be read as assurance
  about anything but `GITHUB_TOKEN`.
- **`--no-verify`.** Same trust model as every other gate stage.

## Enforcement
`~/.claude/scripts/actions-pin.py --check`, wired as lint-gate stage 4c. Scans
`.github/workflows/*.{yml,yaml}` and `.github/actions/**/action.yml`. Fails the push on:

| Rule | Violation |
|---|---|
| **PIN001** | `uses:` reference not pinned to a 40-hex commit SHA |
| **PIN002** | no **top-level** `permissions:` block |
| **PIN003** | `permissions: write-all` |
| **PIN004** | `pull_request_target` trigger without an `# adr-0018: allow-pull-request-target` waiver |

Self-skips when the repo ships neither directory. `--fix` resolves tags to commit SHAs (dereferencing
annotated tags through `git/tags/{sha}`, or the pin lands on the tag object rather than the commit).
`--verify` re-resolves tag comments against pinned SHAs over the network — run it in CI or by hand,
never in the pre-push gate, which must work offline.

On public repos, `repo-protect.sh` additionally requires the gate as a status check before merge.

## Output Schema Impact
**Schema Change Type:** none

## Semantic Drift Assessment
Not applicable — this ADR adds a gate stage and does not alter any tool's output contract.
