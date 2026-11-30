## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Implementing designed issues

Build every issue that came out of a design (grilling, then an ADR, then `ready-for-agent` sub-issues, tracked in `nando-server`) by the loop in `../nando-server/docs/agents/implementing-issues.md`: one at a time, test-first, PR, `/code-review --fix`, green CI, merge.

### Domain docs

Single-context, shared with the server: the canonical `GLOSSARY.md` and `docs/adr/` live in the sibling `nando-server` repo (`../nando-server/GLOSSARY.md`, `../nando-server/docs/adr/`). This repo keeps no glossary of its own. See `docs/agents/domain.md`.

## Device

Nando's main phone is the **iPhone 17** (402×874 pt, @3x), on **iOS 27**, running Nando as a Home Screen PWA. Design and check every screen at that size. The `pr-media` skill (`.claude/skills/pr-media/`) captures screens on it for PRs. Give iPhone steps (Safari, Settings, Home Screen) for iOS 27.

## Design

Build and restyle every screen with the `nando-design` skill (`.claude/skills/nando-design/`): themes, tokens, the shell's building blocks, motion.

## Google Cloud

Nando runs in the GCP project **`benkyo-ferios`**, region **`asia-northeast1`**, as the Cloud Run service `nando-web` beside `nando-server`. Use them in every `gcloud` command (`--project benkyo-ferios`, `--region asia-northeast1`) instead of asking the Owner. The server's `CLAUDE.md` lists what else lives there.
