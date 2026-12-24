# tart

`tart`, as far as a case has said: machines listed, cloned, renamed, deleted and stopped, and what it says to one stopped, held by `serve: [- held: { MACHINE: <name> }]`, or not there; booting one is refused.

Runs on macos.

## Scenarios

- `tart --version`: attested on macos
- `tart list --quiet`: attested on macos
- `tart list --format json`: attested on macos, its output JSON whose members come in any order
- `tart clone <from> <to>`: attested on macos
- `tart rename <from> <to>`: attested on macos
- `tart delete <name>`: attested on macos
- `tart set <name> --random-mac`: attested on macos
- `tart run --no-graphics <name>`: attested on macos
- `tart run --no-graphics --net-bridged <interface> <name>`: attested on macos
- `tart ip <name>`: attested on macos
- `tart ip <name> --wait <seconds>`: attested on macos
- `tart ip <name> --resolver arp`: attested on macos
- `tart ip <name> --wait <seconds> --resolver arp`: attested on macos
- `tart stop <name>`: attested on macos
- `tart stop --timeout <seconds> <name>`: attested on macos
- `tart exec <name> <command>`: attested on macos

## Cases

### clone-of-none

a clone of a machine that is not there is refused

Case file: `programs/tart/cases/clone-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart clone nope gamma`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### clone-onto-a-taken-name

a clone onto the name of a machine that is there is refused, and the machine is kept

Case file: `programs/tart/cases/clone-onto-a-taken-name.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart clone alpha zeta`, which answers exit 64.

Standard error:

```text
Error: VM "zeta" already exists, use --overwrite to replace it
Usage: tart <subcommand>
  See 'tart --help' for more information.
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### clone-then-list

a clone is a machine of its own, listed beside its source

Case file: `programs/tart/cases/clone-then-list.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart clone alpha beta`, which answers exit 0.

Run 2: `tart list --quiet`, which answers exit 0.

Standard output:

```text
alpha
beta
zeta
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### delete-of-none

a delete of a machine that is not there is refused

Case file: `programs/tart/cases/delete-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart delete nope`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### delete-then-list

a machine deleted is listed no more, and the others stay

Case file: `programs/tart/cases/delete-then-list.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart delete zeta`, which answers exit 0.

Run 2: `tart list --quiet`, which answers exit 0.

Standard output:

```text
alpha
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### exec-on-a-stopped-machine

a command sent to a machine that is not running is refused before it runs

Case file: `programs/tart/cases/exec-on-a-stopped-machine.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart exec zeta true`, which answers exit 2.

Standard error:

```text
VM "zeta" is not running
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### exec-on-none

a command sent to a machine that is not there is refused

Case file: `programs/tart/cases/exec-on-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart exec nope true`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### held-clone

a running machine is cloned, and its clone is stopped

Case file: `programs/tart/cases/held-clone.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart clone zeta beta`, which answers exit 0.

Run 2: `tart list --format json`, which answers exit 0.

Standard output:

```text
[
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "beta",
    "Running" : false,
    "Size" : 0,
    "Source" : "local",
    "State" : "stopped"
  },
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "zeta",
    "Running" : true,
```

Standard output, continued:

```text
    "Size" : 0,
    "Source" : "local",
    "State" : "running"
  }
]
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### held-delete

a running machine is not deleted

Case file: `programs/tart/cases/held-delete.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart delete zeta`, which answers exit 1.

Standard error:

```text
VM "zeta" is running
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### held-exec

a command sent to a held machine with no guest agent is refused

Case file: `programs/tart/cases/held-exec.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart exec zeta true`, which answers exit 1.

Standard error:

```text
Failed to connect to the VM using its control socket: The operation couldn’t be completed. (GRPC.GRPCConnectionPoolError error 1.), is the Tart Guest Agent running?
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### held-ip

a held machine with no guest behind it has no address, whatever the wait and the resolver

Case file: `programs/tart/cases/held-ip.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart ip zeta`, which answers exit 1.

Standard error:

```text
no IP address found
```

Run 2: `tart ip zeta --wait 1`, which answers exit 1.

Standard error:

```text
no IP address found
```

Run 3: `tart ip zeta --resolver arp`, which answers exit 1.

Standard error:

```text
no IP address found (not all Linux distributions are compatible with the ARP resolver)
```

Run 4: `tart ip zeta --wait 1 --resolver arp`, which answers exit 1.

Standard error:

```text
no IP address found (not all Linux distributions are compatible with the ARP resolver)
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### held-list

a machine whose lock a process holds is listed as running, the other as stopped

Case file: `programs/tart/cases/held-list.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart list --quiet`, which answers exit 0.

Standard output:

```text
alpha
zeta
```

Run 2: `tart list --format json`, which answers exit 0.

Standard output:

```text
[
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "alpha",
    "Running" : false,
    "Size" : 0,
    "Source" : "local",
    "State" : "stopped"
  },
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "zeta",
    "Running" : true,
```

Standard output, continued:

```text
    "Size" : 0,
    "Source" : "local",
    "State" : "running"
  }
]
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### held-rename

a running machine is not renamed

Case file: `programs/tart/cases/held-rename.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart rename zeta gamma`, which answers exit 1.

Standard error:

```text
VM "zeta" is running
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### held-stop

a running machine stopped with a timeout is stopped, its process ended

Case file: `programs/tart/cases/held-stop.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.
- Starts `held` with `MACHINE=zeta`.

Run 1: `tart stop --timeout 1 zeta`, which answers exit 0.

Run 2: `tart list --format json`, which answers exit 0.

Standard output:

```text
[
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "zeta",
    "Running" : false,
    "Size" : 0,
    "Source" : "local",
    "State" : "stopped"
  }
]
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### ip-of-a-stopped-machine

a stopped machine has no address, whatever the wait; the ARP resolver says so its own way

Case file: `programs/tart/cases/ip-of-a-stopped-machine.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart ip zeta`, which answers exit 1.

Standard error:

```text
no IP address found, is your VM running?
```

Run 2: `tart ip zeta --wait 1`, which answers exit 1.

Standard error:

```text
no IP address found, is your VM running?
```

Run 3: `tart ip zeta --resolver arp`, which answers exit 1.

Standard error:

```text
no IP address found, is your VM running? (not all Linux distributions are compatible with the ARP resolver)
```

Run 4: `tart ip zeta --wait 1 --resolver arp`, which answers exit 1.

Standard error:

```text
no IP address found, is your VM running? (not all Linux distributions are compatible with the ARP resolver)
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### ip-of-none

the address of a machine that is not there is refused, whatever the wait and the resolver

Case file: `programs/tart/cases/ip-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart ip nope`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Run 2: `tart ip nope --wait 1`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Run 3: `tart ip nope --resolver arp`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Run 4: `tart ip nope --wait 1 --resolver arp`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### list-json-of-none

a host with no machine lists an empty list in JSON

Case file: `programs/tart/cases/list-json-of-none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart list --format json`, which answers exit 0.

Standard output:

```text
[

]
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### list-json

the machines are listed in JSON by their names, each stopped, its members read in order

Case file: `programs/tart/cases/list-json.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart list --format json`, which answers exit 0.

Standard output:

```text
[
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "alpha",
    "Running" : false,
    "Size" : 0,
    "Source" : "local",
    "State" : "stopped"
  },
  {
    "Accessed" : "{{iso8601}}",
    "Disk" : 0,
    "Name" : "zeta",
    "Running" : false,
```

Standard output, continued:

```text
    "Size" : 0,
    "Source" : "local",
    "State" : "stopped"
  }
]
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### list-of-none

a host with no machine lists none, and says nothing

Case file: `programs/tart/cases/list-of-none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart list --quiet`, which answers exit 0.

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### list-sorted

the machines are listed by their names, one a line, in the order of the names

Case file: `programs/tart/cases/list-sorted.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart list --quiet`, which answers exit 0.

Standard output:

```text
alpha
zeta
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### rename-of-none

a rename of a machine that is not there is refused

Case file: `programs/tart/cases/rename-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart rename nope gamma`, which answers exit 64.

Standard error:

```text
Error: failed to rename a non-existent local VM: nope
Usage: tart <subcommand>
  See 'tart --help' for more information.
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### rename-onto-a-taken-name

a rename onto the name of a machine that is there is refused

Case file: `programs/tart/cases/rename-onto-a-taken-name.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart rename alpha zeta`, which answers exit 64.

Standard error:

```text
Error: failed to rename VM alpha, target VM zeta already exists, delete it first!
Usage: tart <subcommand>
  See 'tart --help' for more information.
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### rename-then-list

a machine renamed is listed by its new name alone

Case file: `programs/tart/cases/rename-then-list.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart rename alpha beta`, which answers exit 0.

Run 2: `tart list --quiet`, which answers exit 0.

Standard output:

```text
beta
zeta
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### run-bridged-of-none

a machine that is not there is not run bridged either

Case file: `programs/tart/cases/run-bridged-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart run --no-graphics --net-bridged en0 nope`, which answers exit 1.

Standard error:

```text
Error: the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### run-of-none

a machine that is not there is not run

Case file: `programs/tart/cases/run-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart run --no-graphics nope`, which answers exit 1.

Standard error:

```text
Error: the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### set-random-mac

a machine given a random network address says nothing, and is still listed with the others

Case file: `programs/tart/cases/set-random-mac.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/two/`, which lays `.tart/vms/alpha/config.json`, `.tart/vms/alpha/disk.img`, `.tart/vms/alpha/nvram.bin`, `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart set alpha --random-mac`, which answers exit 0.

Run 2: `tart list --quiet`, which answers exit 0.

Standard output:

```text
alpha
zeta
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### stop-of-a-stopped-machine

a stop of a machine that is not running is refused, whatever the timeout

Case file: `programs/tart/cases/stop-of-a-stopped-machine.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart stop zeta`, which answers exit 2.

Standard error:

```text
VM "zeta" is not running
```

Run 2: `tart stop --timeout 1 zeta`, which answers exit 2.

Standard error:

```text
VM "zeta" is not running
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### stop-of-none

a stop of a machine that is not there is refused, whatever the timeout

Case file: `programs/tart/cases/stop-of-none.spec.yaml`

- Runs on macos.
- Ground: `./__fixtures__/one/`, which lays `.tart/vms/zeta/config.json`, `.tart/vms/zeta/disk.img`, `.tart/vms/zeta/nvram.bin` as the home.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart stop nope`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Run 2: `tart stop --timeout 1 nope`, which answers exit 2.

Standard error:

```text
the specified VM "nope" does not exist
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z

### version

tart says its release, the one these cases were answered by

Case file: `programs/tart/cases/version.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`, `TART_HOME=$WORKDIR/.tart`.

Run 1: `tart --version`, which answers exit 0.

Standard output:

```text
2.42.0
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z
