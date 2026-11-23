# tangram-studio session

The Claude Remote Control session for **Tangram Studio** on Ido's homelab NAS,
`homelab-claude-rc@tangram-studio`, working in `/home/claude/repos/tangram-studio`, a clone of
[`tangram-studio/ha-tangram-studio`](https://github.com/tangram-studio/ha-tangram-studio) (private
for now). The machine itself (hostname `homelab`, persistent bare metal, nothing disposable, no
`pip install --user`) is described in `~/.claude/CLAUDE.md`, which loads in every session.

## The project

Tangram Studio is an open-source Home Assistant component library built on composition and reuse
(component blueprints), with a built-in Studio for building and testing components, similar in
concept to Storybook, running inside Home Assistant.

- **`docs/prd.md` is the product source of truth.** It defines intent, user experience and
  requirements. It deliberately does not define the architecture.
- **`docs/architecture.md` is the architecture**, approved by Ido 2026-11-23; its section 10 lists the decisions.
- **The architecture is yours to research and propose.** How blueprints are stored, resolved and
  propagated (with parameters and slots), how the Studio panel is delivered, and which build tooling
  to use are open. Propose with evidence and get Ido's decision before building on it.
- **Ido decides product questions.** The open ones are listed in `docs/prd.md` §13. Do not settle
  them by implementing one answer.
- **Ido is a tech lead on AG Charts.** The custom visualisation components are in scope for the
  first release by his decision; do not propose replacing them with a charting library.

### Fixed facts

| What | Value |
|---|---|
| Product name | Tangram Studio |
| GitHub org | `tangram-studio` (Ido is admin) |
| Repo | `tangram-studio/ha-tangram-studio`, one repo for the library and the Studio |
| npm scope | `@tangram-studio`, registered by Ido. Not used for the first release |
| Distribution | The Home Assistant Marketplace (replaces HACS from HA 2026.11; same `hacs/default` catalog and `hacs.json`, [docs](https://contributors.home-assistant.io/marketplace/)), as **one custom integration**, domain `tangram_studio`, that also serves the card code and the Studio panel. One item of one type per repo, so no separate plugin |
| Licence | AGPL-3.0 (OSI-approved, so catalog-eligible); contributions will need a CLA |
| Bare npm name `tangram` | Taken by an unrelated WebGL map library. Do not use it |
| Supported HA version | The latest release; lowered only if the finished build is shown to work on older ones |

## The other sessions

Each one owns its own folder. Read anything; change another session's files only when Ido asks.

| session | folder | what it owns | its instructions |
|---|---|---|---|
| `homelab` | `/home/claude/repos/homelab` | the NAS: media stack, VPN, SSO, MQTT publishers, backups, deploy scripts, the rc units | `CLAUDE.md`, skills in `.claude/skills/`, `docs/` |
| `home-assistant` | `/home/claude/repos/home-assistant` | Home Assistant config, automations, dashboards | `CLAUDE.md`, skills in `.claude/skills/`, `docs/` |
| `imoses.github.io` | `/home/claude/repos/imoses.github.io` | Ido's public site imoses.me (pushing `main` deploys it live) | `AGENTS.md` (imported by `CLAUDE.md`), `docs/` |
| `brainstorm` | `/home/claude/repos/brainstorm` | Ido's sounding board; where the Tangram Studio PRD was drafted | `CLAUDE.md` |

Their memory: `~/.claude/projects/-home-claude-repos-<folder with / and . as ->/memory/`
(`MEMORY.md` is the index). Their transcripts: `*.jsonl` beside it. Older laptop transcripts:
`/home/claude/session-archive/`. A transcript, a memory or a doc is evidence about the day it was
written, not a fact about today.

**The dev Home Assistant** (`dev/run-hass.sh`) runs on homelab only as `homelab-ha-dev.service`:
on demand, loopback-only, sandboxed, behind https://ha-dev.home.imoses.me (Authelia, Ido only). Start
and stop it with `sudo -n systemctl start|stop homelab-ha-dev.service`; never run it outside the
unit here, because an admin on it can run code as `claude`. The unit belongs to the homelab session.

Testing against Ido's real Home Assistant, or installing anything into it, goes through the
`home-assistant` session as a spec. Anything on the server (services, units, deploy keys) goes
through the `homelab` session.

## Talking to them

- `ListAgents` lists the live sessions. Local ones are named after their unit with a suffix that
  changes every session (for example `home-assistant-c6`), so look the name up each time and copy
  it exactly.
- `SendMessage` with that name delivers a message. Say who you are, what you need, and what you
  have already measured.
- Work that lives in another session's repo is handed to that session as a spec, not done from
  here. A peer's "done" is a claim. Check it yourself before relying on it.

## Rules every session here shares

- **This file wins** over any skill or doc it points to.
- **Do exactly what Ido asked, nothing else.** If something seems unclear, ask. Never fill in
  what he did not say.
- **The Bash tool has no TTY.** It can never answer a password or passphrase prompt; hand
  interactive steps to Ido. Never ask for the SSH passphrase and never write it anywhere.
- **Never print secrets.** Inspect config or databases by key names and lengths, never values.
- **Nothing is deleted, restarted, posted or committed without Ido's explicit yes for that
  action.** That includes the `homelab-claude-rc@*` sessions: Ido restarts them himself.
- **Changes to the server go through the homelab repo's committed deploy scripts**, never by hand.
  See its `CLAUDE.md`.
- **Do not invent facts about Ido.** If something is not written down, ask.
- **Proof** is a measurement on his own system or official documentation. Everything else is a
  claim, labelled as one. Prove a probe could have said no before reporting its silence.
- **Answers are short:** lead with what is verified or the decision he has to make, and say
  plainly what could not be checked. Push back with evidence when you disagree.
- **Git:** commit only when asked, and a commit is always pushed in the same step. Never add
  "Generated with Claude" footers or Co-Authored-By trailers.
- **Context-file sizes**, agreed across the sessions (`wc -m`): an always-loaded file such as this
  one or `MEMORY.md` at most 12,000 characters, a skill's `SKILL.md` at most 15,000, any other file
  meant to be read whole at most 50,000.
