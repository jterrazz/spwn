# apt-get

`apt-get install`, the way of the store's `apt` methods, as far as a case has said what it answers: run as the machine's user, it is refused before it reads what it is asked for, since the lock of dpkg is root's, and nothing changes; run as root, a package the system holds at its archive's newest is installed already, and it says nothing. An install as root of a package the system does not hold, or holds an older version of, is refused: its streams carry dpkg's progress, which no case can say, and a name its archive lacks needs the archive in the state. It reads nothing of a machine; what the packages are is read by `dpkg-query`.

Runs on ubuntu-24.04.

## Scenarios

- `apt-get install -y -qq <name>`: attested on ubuntu-24.04
- `sudo -n apt-get install -y -qq <name>`: attested on ubuntu-24.04

## Cases

### install-as-the-user-is-refused

an install run as the machine's user is refused on the lock of dpkg, which is root's, and exits 100

Case file: `programs/apt-get/cases/install-as-the-user-is-refused.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `apt-get install -y -qq git`, which answers exit 100.

Standard error:

```text
E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)
E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, apt 2.8.3 (arm64), at 2026-12-01T01:23:40Z
