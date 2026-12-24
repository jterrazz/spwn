# df

`df -Pk` of a folder a disk is mounted on, in the portable form: its head, then one line of the disk in kibibytes, its size, what is used, what is left and the share used, as the state reports it: `/`, the disk the root folder is on, and `/System/Volumes/Data`, the volume a Mac keeps its data on. On Ubuntu the line is the GNU one and each column is as wide as its heading or its number; on a Mac the columns are its own, each as wide as its heading, and what is left is the volume container's. On both, the device and what is left are the ones the state names, what is left the size less what is used when it names none, and the share is the used part of what is used and left, rounded up. A state that reports no such disk is refused. It reads nothing of a machine.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `df -Pk /`: compared by its shape on ubuntu-24.04, attested on macos
- `df -Pk /System/Volumes/Data`: run by no case on ubuntu-24.04, attested on macos

## Cases

### data-seeded-on-darwin

the volume a Mac keeps its data on, in kibibytes, in the container it shares with the root

Case file: `programs/df/emulated/data-seeded-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `hardware` as `{"hardware":{"data":{"size":79475671040,"used":40476139520},"kernel":"Darwin","load":[0.34,0.61,0.65],"memory":{"available":613654528,"total":8589934592},"processors":6,"received":19880624792,"root":{"size":79475671040,"used":12639047680},"written":648314198016},"power":{"battery":false,"onBattery":false,"percent":0}}`.
- Starts from the states `volumes` as `{"data":{"device":"/dev/disk2s5","free":15568523264},"root":{"device":"/dev/disk2s1s1","free":15568523264}}`.

Run 1: `df -Pk /System/Volumes/Data`, which answers exit 0.

Standard output:

```text
Filesystem   1024-blocks     Used Available Capacity  Mounted on
{{device:12}} {{bytes:11}} {{bytes:8}} {{bytes:9}} {{percent:6}}    /System/Volumes/Data
```

Status:

- macos: attested by runner `ab743d81` on macOS 26.6.2, at 2026-12-02T13:20:00Z

### root-on-linux

the disk the root folder is on, in kibibytes, the share used rounded up

Case file: `programs/df/emulated/root-on-linux.spec.yaml`

- Runs on ubuntu-24.04, as a case of the Linux kernel alone.
- Environment: `HOME=$WORKDIR`.

Run 1: `df -Pk /`, which answers exit 0.

Standard output:

```text
Filesystem     1024-blocks    Used Available Capacity Mounted on
/dev/root         30298176 4862140  25436036      17% /
```

Status:

- ubuntu-24.04: pending, no real run attested it

### root-seeded-on-darwin

the disk a Mac's root folder is on, in the columns a Mac pads

Case file: `programs/df/emulated/root-seeded-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `hardware` as `{"hardware":{"data":{"size":79475671040,"used":40476139520},"kernel":"Darwin","load":[0.34,0.61,0.65],"memory":{"available":613654528,"total":8589934592},"processors":6,"received":19880624792,"root":{"size":79475671040,"used":12639047680},"written":648314198016},"power":{"battery":false,"onBattery":false,"percent":0}}`.
- Starts from the states `volumes` as `{"data":{"device":"/dev/disk2s5","free":15568523264},"root":{"device":"/dev/disk2s1s1","free":15568523264}}`.

Run 1: `df -Pk /`, which answers exit 0.

Standard output:

```text
Filesystem     1024-blocks     Used Available Capacity  Mounted on
{{device:14}} {{bytes:11}} {{bytes:8}} {{bytes:9}} {{percent:6}}    /
```

Status:

- macos: attested by runner `ab743d81` on macOS 26.6.2, at 2026-12-02T13:20:00Z
