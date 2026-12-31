# Stage A discovery — shared development stack pinning

Status: **discovery only**. No stack was implemented, no version was frozen
by this report, and no file in any of the three repositories was changed
except this report in `supreme-parakeet`. The acceptance criteria for this
stage require evidence and a change map; they do **not** require — and this
report does not make — a decision on shared exact versions.

Campaign: shared development stack across `supreme-parakeet`,
`literate-lamp`, and `miniature-train`, with the roles

| Component | Role in the shared stack |
|---|---|
| Node | runtime |
| TypeScript | npm package (dev dependency) |
| Bun | package manager |

Requested by: ticket R-3 / T-2 (Stage A discovery). Local branch:
`hub/next` in `supreme-parakeet` (hub base `main`).

## 1. Method

Each repository was audited read-only against the live remotes, in this
order:

1. `git ls-remote --heads --tags` for every repository — all heads and tags
   enumerated before any local clone was trusted.
2. Full `git log --all --oneline --name-status` and, for every commit in
   history, `git ls-tree -r --name-only` — so a file that exists on another
   branch, or only in an earlier commit, could not be missed.
3. `git grep -i -n -E 'node|typescript|bun|npm|engine|packageManager|nvm|version' HEAD -- .`
   (case-insensitive, all tracked files) in each repository.
4. Working-tree check (`ls -la`, `git status`) to catch untracked or
   uncommitted configuration that history alone would not show.
5. For `supreme-parakeet`, the local checkout was fetched explicitly
   (`main` and `hub/next`) and the two refs were compared directly.
6. Because parallel `hub/*` branches appeared in all three remotes while
   this audit was running, every one of them was cloned at full depth and
   audited separately (§3). Those branches were **not** merged into, or
   mistaken for, the baseline.

The other two repositories were cloned only into scratch directories
(`/tmp/literate-lamp`, `/tmp/miniature-train`) for inspection. Neither was
modified: both `git status` results were clean (`## main...origin/main`).

Locally installed tool versions in this throwaway sandbox (observed, **not**
evidence and **not** candidates for a pin) were: `node v24.22.3`,
`npm 11.19.1`, `bun 1.4.5`, `git 2.39.5`. They appear in this report only
to record that they were deliberately **not** used as a source of pin
values — a sandbox image is not a maintainer environment and not CI.
No version in §2 is taken from any local install, from a prior note, or
from a guess. The versions in §3 are quoted from the parallel branches'
own files and are attributed to those branches, not adopted here.

## 2. Findings on the baseline branches (`main` and `hub/next`)

On the baseline, all three repositories are identical in shape: one
`Initial commit` containing a one-line `README.md`, and no other file,
branch difference, or tag.

### 2.1 `supreme-parakeet` — https://github.com/mihai-ufy/supreme-parakeet.git

- Heads (remote, `git ls-remote --heads`): `main` and `hub/next`, both at
  `1a4d919c9a83c2484f34e40a71a8a1d0acc4d6c7`.
- Tags: **none**.
- History: one commit — `1a4d919 Initial commit` — adding exactly one
  file, `README.md`, containing only `# supreme-parakeet`.
- Tree at `HEAD` (`git ls-tree -r --name-only`): `README.md` only.
- `git grep -i` for Node / TypeScript / Bun / npm / `engines` /
  `packageManager` / nvm / version: **no matches**.
- Working tree: `README.md` only.

| Component | Current pin | Evidence |
|---|---|---|
| Node runtime | **None — no pin exists.** No `.nvmrc`, `.node-version`, `engines`, CI matrix, Dockerfile, or docs mention. | `git ls-tree -r --name-only HEAD` → `README.md`; `git grep -i` → no matches. |
| TypeScript (npm) | **None — no pin exists.** No `package.json`, no `tsconfig.json`, no lockfile. | Same tree and grep evidence as above. |
| Bun (package manager) | **None — no pin exists.** No `package.json`, no `bun.lock*`, no `packageManager` field. | Same tree and grep evidence as above. |

### 2.2 `literate-lamp` — https://github.com/mihai-ufy/literate-lamp.git

- Heads (remote, `git ls-remote --heads`): `main` and `hub/next`, both at
  `00474e539137f32fba764f225446a7eed75c9887`.
- Tags: **none**.
- History: one commit — `00474e5 Initial commit` — adding exactly one
  file, `README.md`, containing only `# literate-lamp`.
- Tree at `HEAD`: `README.md` only. `git grep -i` (same pattern): **no matches**.
- Working tree of the scratch clone: `README.md` only, `git status` clean.

| Component | Current pin | Evidence |
|---|---|---|
| Node runtime | **None — no pin exists.** | `git ls-tree -r --name-only HEAD` → `README.md`; `git grep -i` → no matches. |
| TypeScript (npm) | **None — no pin exists.** No `package.json`, no `tsconfig.json`, no lockfile. | Same evidence. |
| Bun (package manager) | **None — no pin exists.** No `package.json`, no `bun.lock*`, no `packageManager` field. | Same evidence. |

### 2.3 `miniature-train` — https://github.com/mihai-ufy/miniature-train.git

- Heads (remote, `git ls-remote --heads`): `main` and `hub/next`, both at
  `aa49f4e51625bdb4510213e0a1ed12d8d18a4888`.
- Tags: **none**.
- History: one commit — `aa49f4e Initial commit` — adding exactly one
  file, `README.md`, containing only `# miniature-train`.
- Tree at `HEAD`: `README.md` only. `git grep -i` (same pattern): **no matches**.
- Working tree of the scratch clone: `README.md` only, `git status` clean.

| Component | Current pin | Evidence |
|---|---|---|
| Node runtime | **None — no pin exists.** | `git ls-tree -r --name-only HEAD` → `README.md`; `git grep -i` → no matches. |
| TypeScript (npm) | **None — no pin exists.** No `package.json`, no `tsconfig.json`, no lockfile. | Same evidence. |
| Bun (package manager) | **None — no pin exists.** No `package.json`, no `bun.lock*`, no `packageManager` field. | Same evidence. |

### Summary (baseline)

**No repository has any Node, TypeScript, or Bun pin, configuration, or
dependency declaration of any kind** on `main` or `hub/next`. There is no
`package.json`, no lockfile of any manager, no `.nvmrc` / `.node-version`,
no `engines` or `packageManager` field, no `tsconfig.json`, no CI
configuration, and no documentation mentioning any of the three
components — in any baseline commit, tag, or working tree.

## 3. Parallel `hub/*` branches found during the audit (not the baseline)

While this audit was running, three implementation branches appeared in
the remotes, each a single commit on top of the corresponding
`Initial commit`, none merged into `main` or `hub/next`:

| Repo | Branch | Commit | Subject |
|---|---|---|---|
| `supreme-parakeet` | `hub/t-3` | `52fd2896832643e3b485fe45b8e1a39c6cf17697` | Pin development stack exactly: node 24.13.0, typescript 6.0.3, bun 1.4.5 (R-4) |
| `literate-lamp` | `hub/t-3` | `0db2872e442369954554a593305c3983d543184d` | Apply campaign R-4: pin node 24.13.0, typescript 6.0.3, bun 1.4.5 |
| `miniature-train` | `hub/t-3` | `0f4ae3eb10220a3b83859203b56f312fdd2b9fcd` | Apply campaign R-4: standardize development stack |
| `literate-lamp` | `hub/t-2` | `28f0a861f26f86f3068f0f1ab75fea478223f22d` | docs: Stage A discovery — shared Node/TypeScript/Bun pin audit (R-3) |
| `miniature-train` | `hub/t-2` | `3b4d591b50f1153bd50bce82846ed75b0a7fb21f` | docs: Stage A discovery — no Node/TypeScript/Bun pins in any of the three repos |

These are **parallel R-4 implementation work by other sandboxes**, not
this ticket's Stage A discovery. They were audited read-only to check
whether the baseline finding still holds, and to record what they
propose, so a later Stage B does not duplicate or contradict them.
**This report neither adopts nor endorses their versions**; it quotes
them only as file evidence.

### 3.1 What the `hub/t-3` branches pin (file evidence)

All three `hub/t-3` branches pin the **same exact triple**:
Node **24.13.0**, TypeScript **6.0.3**, Bun **1.4.5** — in every case as
exact strings, not ranges. Verified in each branch's `package.json`:

```json
"engines": { "node": "24.13.0", "bun": "1.4.5" },
"packageManager": "bun@1.4.5",
"devDependencies": { "typescript": "6.0.3" }
```

The supporting files differ slightly per repo (see §4):

- **`supreme-parakeet` (`hub/t-3`)**: adds `.gitignore`, `.node-version`
  (`24.13.0`), `.nvmrc` (`24.13.0`), `.tool-versions` (`bun 1.4.5`,
  `node 24.13.0`), `bun.lock`, `mise.toml` (`node = "24.13.0"`,
  `bun = "1.4.5"`), `package.json`; edits `README.md` with the table.
  No `tsconfig.json`, no `.bun-version`, no Dockerfile.
- **`literate-lamp` (`hub/t-3`)**: adds `.bun-version` (`1.4.5`),
  `.gitignore`, `.node-version` (`24.13.0`), `.nvmrc` (`24.13.0`),
  `.tool-versions` (`nodejs 24.13.0`, `bun 1.4.5`), `Dockerfile`
  (`FROM node:24.13.0`, `ENV BUN_VERSION=1.4.5`), `bun.lock`,
  `package.json` (including a `volta` block with the same values);
  edits `README.md`. No `tsconfig.json`, no `mise.toml`.
- **`miniature-train` (`hub/t-3`)**: adds `.gitignore`,
  `.node-version` (`24.13.0`), `.nvmrc` (`24.13.0`), `.tool-versions`
  (`node 24.13.0`, `bun 1.4.5`), `bun.lock`, `package.json` (`type`:
  `module`); edits `README.md`. No `tsconfig.json`, no `.bun-version`,
  no `mise.toml`, no Dockerfile.

The three `bun.lock` files are identical except for the workspace
`name` field; all record `typescript@6.0.3` with the same sha512
integrity hash, and no other dependency. No `tsconfig.json` exists on
any `hub/t-3` branch.

### 3.2 Parallel Stage A discovery reports (`hub/t-2` in two repos) — not pins

Two other sandboxes each committed a Stage A discovery report on their
own `hub/t-2` branch. Neither installs or pins anything:

- **`literate-lamp` `hub/t-2`**
  (`28f0a861f26f86f3068f0f1ab75fea478223f22d`, single commit on
  `Initial commit`) adds only `docs/stage-a-stack-discovery.md`. It
  reports the same baseline finding as §2 (all three repos empty, no
  pins), and additionally records *registry/release heads probed
  read-only on 2026-12-31* — Node `26.15.1`, TypeScript `7.1.2`,
  Bun `1.5.0` — under the heading "Candidate versions observed …
  **NOT adopted**". Those numbers are that report's observations, not
  this report's findings and not a decision: this audit did not probe
  registries, and the candidate triple there differs from the
  `hub/t-3` triple in §3.1, which is itself evidence that no shared
  triple has been chosen yet.
- **`miniature-train` `hub/t-2`**
  (`3b4d591b50f1153bd50bce82846ed75b0a7fb21f`, single commit on
  `Initial commit`) adds only `docs/discovery/stage-a-shared-stack.md`.
  It reports the same baseline finding as §2 and proposes no
  versions at all.

Both are **prior work, not evidence relied on here**: every finding in
§2 was re-derived from the remotes by this audit. Their existence is
recorded so this report is not mistaken for the first discovery pass
on this campaign, and so Stage B does not have to re-probe from zero.

### 3.3 Consequence for this Stage A

The baseline finding (§2) stands: **no pin exists on `main` or
`hub/next` in any repo.** The `hub/t-3` branches show that a candidate
shared exact triple already exists as *unmerged, parallel
implementation work* — but Stage A cannot treat it as decided, because
it was produced outside this discovery ticket, is not on any baseline
branch, and its provenance (who chose those numbers, and why) is not
recorded in the branches themselves. Stage B must either ratify that
triple explicitly, or supersede it with a documented decision.

## 4. Shared exact-pin selection: what the evidence does and does not support

On the baseline evidence alone (§2), **no exact (not range) Node,
TypeScript, or Bun version can be identified from repository evidence,
because no repository constrains any of them.** Writing a triple here
without the `hub/t-3` discovery would be inventing versions, which this
stage forbids.

The only candidate triple in evidence is the one quoted in §3.1, and
it is evidence of *parallel implementation*, not of a *decision*. The
evidence still needed to choose (or ratify) a shared triple is:

1. **A human decision on the Node line** — which LTS line (or other
   line) is intended to be supported, and whether it must still be
   supported at freeze time. Nothing on the baseline answers this.
2. **A human decision on the TypeScript adoption model** — whether
   TypeScript is adopted in all three repositories (same `tsconfig` /
   strictness profile) or only where a repo actually uses it. All
   three are empty, and no `hub/t-3` branch adds a `tsconfig.json`, so
   there is no usage to derive this from.
3. **A human decision on Bun's role and pinning mechanism** — Bun as
   the sole package manager (one `bun.lock`, Node as runtime only), or
   Bun alongside Node with both pinned. The role stated in the
   campaign brief is "package manager"; the mechanism is not yet
   decided. The `hub/t-3` branches assume the first reading, but that
   is an implementation assumption, not a recorded decision.
4. **A human decision on the pinning surface** — which files are the
   single source of truth (see §5), and whether a version-manager
   file, an `engines` / `packageManager` field, or both carry the pin.
   The `hub/t-3` branches use several surfaces at once and do not say
   which one wins if they disagree.
5. **Explicit ratification or supersession of a candidate triple** —
   two different candidate sets now exist in parallel work: the
   `hub/t-3` implementation triple (§3.1) and the registry-probed
   candidates in `literate-lamp` `hub/t-2` (§3.2). If either is to
   become the shared stack, that choice must be recorded as a
   decision, with its provenance, rather than inherited silently from
   a parallel branch. Until then, the shared triple is
   **undecided**, and this report does not claim one.

## 5. Change map — what adopting shared exact pins would require

On the baseline, adoption is **creation, not migration**: there is no
existing pin to replace, no lockfile to regenerate, no dependency to
re-resolve, and no behaviour to preserve. Per repository, the files a
future Stage B would need to create (or, once decided, to edit) are:

| File | Purpose for the shared stack | Status on baseline |
|---|---|---|
| `package.json` | `engines.node` (exact Node pin), `packageManager` (exact Bun pin, e.g. `bun@<version>`), `devDependencies.typescript` (exact TypeScript pin), scripts. | **Does not exist** in any of the three repos. |
| `bun.lock` | Generated lockfile committing the resolved dependency set, including the exact TypeScript version. Regenerated by Bun, never hand-edited. | **Does not exist** in any of the three repos. |
| `.nvmrc` | Human/tool-readable exact Node pin for version managers that read it. | **Does not exist** in any of the three repos. |
| `tsconfig.json` | TypeScript compiler configuration, once TypeScript is adopted. | **Does not exist** in any of the three repos. |
| `README.md` | Document the shared stack: exact Node / TypeScript / Bun versions and how to install them. | Exists, but contains only the repo title — no stack documentation. |

Notes on the map:

- The same five files would be created in all three repositories with
  **identical** pin values; that identity is the point of a shared stack.
- Pinning is redundant by design in the future state: `package.json`
  fields are the machine-readable source of truth, `.nvmrc` serves
  version managers, and the lockfile proves resolution. Stage B must
  keep them consistent and say which one wins if they disagree.
- The `hub/t-3` branches (§3.1) already demonstrate this file set in
  practice, plus repo-specific extras (`mise.toml` in
  `supreme-parakeet`; `.bun-version` and `Dockerfile` in
  `literate-lamp`). They do not change the baseline map; they show
  that a Stage B landing would most likely take the shape of merging
  or superseding those branches, not inventing a new file set.
- No other file in any of the three repositories would need to change:
  there is no CI, editor config, or script present that could encode a
  version.
- This map is a *discovery* artefact. It does not authorise creating
  any of these files; that is Stage B work, gated on §4.

## 6. What this stage deliberately did not do

- No `package.json`, lockfile, `.nvmrc`, `tsconfig.json`, CI file, or
  other configuration was created or edited in any repository.
- No package was installed, no dependency was added, and no version was
  frozen or proposed by this report. The triple quoted in §3.1 is
  attributed to the parallel `hub/t-3` branches and is not adopted here.
- The scratch clones of `literate-lamp`, `miniature-train`, and the
  `hub/*` branches in `/tmp` were left unmodified; no commit was made
  in any of them. All three `hub/t-3` branches and both `hub/t-2`
  discovery branches were inspected read-only.
- Prior shared-memory notes by other sandboxes recorded a similar
  "empty, no pins" observation. They were **not** used as evidence
  here; every finding above was re-derived from the remotes in §1.

## 7. Stage B entry criteria (for whoever picks this up)

1. Human decision: exact Node version (one LTS line, supported at
   freeze time).
2. Human decision: exact TypeScript version (stable release only).
3. Human decision: exact Bun version (stable release only) and whether
   Bun is the sole package manager.
4. Human decision: pinning surface (which of `package.json`,
   `.nvmrc`, lockfile is authoritative) and whether TypeScript is
   adopted in all three repos or only where used.
5. Explicit ratification of, or supersession of, the `hub/t-3`
   candidate triple (§3.1) — recorded as a decision, not inherited.
6. Only then: land §5 identically in all three repositories (most
   likely by merging or superseding the `hub/t-3` branches), and
   re-verify with the same `git ls-tree` / `git grep` checks used here
   that the pins are present, exact, and identical across the three.

## 8. Evidence index

| Repo | Baseline: `main` = `hub/next` | Tracked files at baseline | Grep result | Parallel branches audited |
|---|---|---|---|---|
| `supreme-parakeet` | `1a4d919c9a83c2484f34e40a71a8a1d0acc4d6c7` | `README.md` | no matches | `hub/t-3` `52fd289…` |
| `literate-lamp` | `00474e539137f32fba764f225446a7eed75c9887` | `README.md` | no matches | `hub/t-3` `0db2872…`, `hub/t-2` `28f0a86…` |
| `miniature-train` | `aa49f4e51625bdb4510213e0a1ed12d8d18a4888` | `README.md` | no matches | `hub/t-3` `0f4ae3e…`, `hub/t-2` `3b4d591…` |

All three remotes reported zero tags. Audit performed 2026-12-31.
