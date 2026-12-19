# systemctl

`systemctl is-active` and `is-enabled`, as far as a case has said what they respond: a unit is named with or without its `.service`; a service the state knows says its word, `active` and `enabled` exiting 0 and `disabled` exiting 1; a unit the system does not know is `inactive` and `not-found`, each exiting 4. A word no case has said is refused. What it reads of a machine is every service and its two words.

Runs on ubuntu-24.04.

States of the state it declares: [services](../states/services.md).

## Scenarios

- `systemctl is-active <unit>`: attested on ubuntu-24.04
- `systemctl is-enabled <unit>`: attested on ubuntu-24.04

## Cases

### ssh-runs-but-is-not-enabled

the ssh server runs, started by its socket, and is not enabled to start with the system

Case file: `programs/systemctl/cases/ssh-runs-but-is-not-enabled.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `systemctl is-active ssh`, which answers exit 0.

Standard output:

```text
active
```

Run 2: `systemctl is-enabled ssh`, which answers exit 1.

Standard output:

```text
disabled
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, systemd 255 (255.4-1ubuntu8.18), at 2026-12-01T01:23:40Z

### tailscaled-runs-and-is-enabled

the Tailscale daemon its package installs runs and starts with the system

Case file: `programs/systemctl/cases/tailscaled-runs-and-is-enabled.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `systemctl is-active tailscaled`, which answers exit 0.

Standard output:

```text
active
```

Run 2: `systemctl is-enabled tailscaled`, which answers exit 0.

Standard output:

```text
enabled
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, systemd 255 (255.4-1ubuntu8.18), at 2026-12-01T01:23:40Z

### unit-not-found

a unit the system does not know is inactive and not found, and each read exits 4

Case file: `programs/systemctl/cases/unit-not-found.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `systemctl is-active nosuch.service`, which answers exit 4.

Standard output:

```text
inactive
```

Run 2: `systemctl is-enabled nosuch.service`, which answers exit 4.

Standard output:

```text
not-found
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, systemd 255 (255.4-1ubuntu8.18), at 2026-12-01T01:23:40Z
