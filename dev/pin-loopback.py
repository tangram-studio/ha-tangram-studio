"""Pin the development Home Assistant's HTTP server to loopback, before every start.

The dev instance runs as the `claude` account. An admin on it can install integrations, which are
Python code, so it must never be reachable from the LAN. Since HA 2026.11 the HTTP settings live in
`.storage/http`, not configuration.yaml. This rewrites them so HA binds 127.0.0.1 only and trusts
only the reverse proxy on the same host, and drops any pending (UI-made) HTTP change.

Run with the system Python: python3 -I dev/pin-loopback.py dev/config
"""

import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

PINNED = {
    "server_host": ["127.0.0.1"],
    "server_port": 8123,
    "use_x_forwarded_for": True,
    "trusted_proxies": ["127.0.0.1"],
    "login_attempts_threshold": 5,
    "ip_ban_enabled": True,
}
DEFAULTS = {
    "cors_allowed_origins": ["https://cast.home-assistant.io"],
    "ssl_profile": "intermediate_v6",
    "use_x_frame_options": True,
    "error": None,
    "error_message": None,
}


def main(config_dir: str) -> None:
    path = Path(config_dir, ".storage", "http")
    if path.exists():
        doc = json.loads(path.read_text())
        # 3.2 (HA 2026.12) only added ssl_peer_certificate_remote, which does not bear on binding.
        if (doc.get("version"), doc.get("minor_version")) not in ((3, 1), (3, 2)):
            sys.exit(f"{path}: unexpected HTTP store version; check pin-loopback.py against HA")
    else:
        doc = {"version": 3, "minor_version": 1, "key": "http", "data": {"stable": {}}}

    data = doc["data"]
    stable = {**DEFAULTS, **data.get("stable", {}), **PINNED}
    stable.setdefault("created_at", datetime.now(UTC).isoformat())
    if data.get("pending"):
        print("pin-loopback: discarding a pending HTTP change", file=sys.stderr)
    doc["data"] = {"stable": stable, "pending": None, "yaml_migration_done": True}

    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".pin")
    tmp.write_text(json.dumps(doc, indent=2))
    os.replace(tmp, path)


if __name__ == "__main__":
    main(sys.argv[1])
