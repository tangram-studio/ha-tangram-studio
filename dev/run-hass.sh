#!/usr/bin/env bash
# Start the development Home Assistant with this repo's integration linked in.
#
# LOOPBACK ONLY: pin-loopback.py binds it to 127.0.0.1:8123 before every start. The reverse proxy
# on this host (Caddy, behind Authelia) is the only way in. Never Ido's real Home Assistant.
#
# HA exits with code 100 to ask for a restart (it expects a supervisor); this loop is that
# supervisor, re-pinning loopback each time.
set -uo pipefail
cd "$(dirname "$0")/.."

if [[ ! -x .venv/bin/hass ]]; then
  echo "No project venv. Create it: python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt" >&2
  exit 1
fi
if [[ ! -f custom_components/tangram_studio/frontend/tangram-studio.js ]]; then
  echo "No frontend build. Run: npm run build (or npm run watch in another terminal)" >&2
  exit 1
fi

mkdir -p dev/config/custom_components
ln -sfn ../../../custom_components/tangram_studio dev/config/custom_components/tangram_studio

# Stand-ins for voice modules that need a compiler; without them the frontend cannot load services.
export PYTHONPATH="$PWD/dev/stubs"

while true; do
  python3 -I dev/pin-loopback.py dev/config || exit 1
  .venv/bin/hass -c dev/config "$@"
  rc=$?
  [[ $rc -eq 100 ]] || exit "$rc"
  echo "Home Assistant asked for a restart; starting it again" >&2
done
