# sudo

`sudo` has cases and no definition of its own.

Runs on ubuntu-24.04.

## Cases

### apt-get-install-of-a-held-package

an install as root of a package the system holds at the archive's newest says nothing and succeeds

Case file: `programs/sudo/cases/apt-get-install-of-a-held-package.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `sudo -n apt-get install -y -qq tailscale`, which answers exit 0.

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, Sudo version 1.9.15p5, at 2026-12-01T01:23:40Z
