# ioreg

`ioreg -r -c IOBlockStorageDriver -k Statistics`, the drivers of a Mac's disks with what each counted since the Mac started, as far as a case has said it: one driver, whose bytes written are what the state reports written, every other count a constant the state does not hold. A kernel that is not a Mac's is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `ioreg -r -c IOBlockStorageDriver -k Statistics`: unattested on macos

## Cases

### statistics

a Mac's disk driver says what it wrote since the Mac started, in bytes

Case file: `programs/ioreg/cases/statistics.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `ioreg -r -c IOBlockStorageDriver -k Statistics`, which answers exit 0.

Standard output:

```text
+-o IOBlockStorageDriver  <class IOBlockStorageDriver, id 0x100000a2b, registered, matched, active, busy 0 (0 ms), retain 7>
    {
      "Statistics" = {"Operations (Write)"=120000,"Bytes (Read)"=4294967296,"Errors (Write)"=0,"Bytes (Write)"=8589934592,"Operations (Read)"=90000,"Errors (Read)"=0}
    }
```

Status:

- macos: pending, no real run attested it
