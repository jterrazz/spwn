# ioreg

`ioreg -r -c IOBlockStorageDriver -k Statistics`, the drivers of a Mac's disks with every property of each, what it counted since the Mac started among them, and the disk under it, as far as a case has said it: one driver, whose bytes written are what the state reports written, every other count a constant the state does not hold. A kernel that is not a Mac's is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `ioreg -r -c IOBlockStorageDriver -k Statistics`: compared by its shape on macos

## Cases

### statistics

a Mac's disk driver says what it wrote since the Mac started, in bytes

Case file: `programs/ioreg/cases/statistics.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `ioreg -r -c IOBlockStorageDriver -k Statistics`, which answers exit 0.

Standard output (␠ is a space):

```text
+-o IOBlockStorageDriver  <class IOBlockStorageDriver, id 0x100000a2b, registered, matched, active, busy 0 (0 ms), retain 7>
  | {
  |   "IOClass" = "IOBlockStorageDriver"
  |   "CFBundleIdentifier" = "com.apple.iokit.IOStorageFamily"
  |   "IOProviderClass" = "IOBlockStorageDevice"
  |   "IOPropertyMatch" = {"device-type"="Generic"}
  |   "IOPowerManagement" = {"CapabilityFlags"=0,"CurrentPowerState"=0}
  |   "IOProbeScore" = 0
  |   "IOMatchedAtBoot" = Yes
  |   "IOGeneralInterest" = "IOCommand is not serializable"
  |   "IOMatchCategory" = "IODefaultMatchCategory"
  |   "Statistics" = {"Operations (Write)"=120000,"Latency Time (Write)"=0,"Bytes (Read)"=4294967296,"Errors (Write)"=0,"Total Time (Read)"=36000000000,"Latency Time (Read)"=0,"Retries (Read)"=0,"Errors (Read)"=0,"Total Time (Write)"=48000000000,"Bytes (Write)"=8589934592,"Operations (Read)"=90000,"Retries (Write)"=0}
  |   "IOPersonalityPublisher" = "com.apple.iokit.IOStorageFamily"
  |   "CFBundleIdentifierKernel" = "com.apple.iokit.IOStorageFamily"
  | }
```

Standard output (␠ is a space), continued:

```text
  |␠
  +-o Disk Media  <class IOMedia, id 0x100000a2c, registered, matched, active, busy 0 (0 ms), retain 11>
    +-o IOMediaBSDClient  <class IOMediaBSDClient, id 0x100000a2d, registered, matched, active, busy 0 (0 ms), retain 6>
```

Status:

- macos: pending, no real run attested it
