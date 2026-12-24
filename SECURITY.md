# Security

## Reporting a problem

Please do not report a security problem in a public issue. Report it privately, through GitHub's
[private vulnerability reporting](https://github.com/tangram-studio/ha-tangram-studio/security/advisories/new)
(the repository's **Security** tab → **Report a vulnerability**).

Say what an attacker could do, what they need first (such as a Home Assistant login, or an
administrator's), and how to reproduce it. Once it is fixed and released, the advisory is
published.

## Supported versions

Only the latest release is supported, and fixes go into a new release; earlier ones are not
patched. Tangram Studio supports Home Assistant 2026.10 and later.

## What it can reach

Tangram Studio runs inside Home Assistant, with Home Assistant's own permissions:

- Its cards run in the browser of whoever looks at the dashboard, with that user's access.
- Every logged-in user can read the tangrams and themes, which the cards need to draw. The Studio,
  and every change to tangrams and themes, are for administrators only.
- A tangram can call any action its viewer may call, load a picture from any address and hold any
  Home Assistant template or card, as a dashboard can. Import one only if you trust it: Import lists
  its actions, addresses, templates and other cards first, and draws nothing of it until then.
- Tangram files in `config/tangram/` are read as plain YAML: tags such as `!include`, `!env_var` and
  `!secret` are refused.
