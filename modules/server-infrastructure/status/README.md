# Host status collectors

Independent Linux read-only status collection from a trusted, explicit runtime catalog. No network listener or new timer is created. Reuses native systemd, Docker, local Git, SQLite, NTP and HTTP probes; provider-specific ledgers are optional registered adapters, not mandatory applications.

Run from the repository:
```sh
PYTHONPATH=modules/server-infrastructure python3 -m status.collect \
  --config-dir /absolute/path/to/config \
  --state-dir /absolute/path/to/state \
  --backup-root /absolute/path/to/backups
```

The configuration directory contains `runtime.json` (schema_version 1, services, timers and storage_targets arrays, optional control_plane/probes/certificates/ai_usage_sources) and `project-registry.json` (projects array). Use a trusted non-secret catalog; the process reads native status under its existing OS authority. No automatic installation or privilege escalation. Optional `--owner` and `--group` select snapshot ownership when authorized, and `--day-offset-hours` selects the daily usage reporting boundary. The two versioned JSON snapshots retain the existing Console contract.

The original host implementation was migrated from Infra on 2026-12-08; the native installation and status timer use the same explicit inputs. Provider queries describe existing service/usage observations, not global billing or proof of successful business workflows. Unavailable sources are not interpreted as zero. The package does not install provider applications or write their data.
