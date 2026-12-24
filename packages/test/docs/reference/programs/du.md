# du

`du -skPx <path>`, the kibibytes a file or a folder takes in blocks of 4 KiB, a Linux folder a block of its own, said before the path as given; a path not there and a folder the user cannot read are said in each du's words, and what such a folder holds is not counted; a Mac's says no size at all for the folder it was given when it can not read it.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `du -skPx <path>`: attested on ubuntu-24.04, attested on macos

## Cases

### empty-on-darwin

a file with no byte takes no block

Case file: `programs/du/cases/empty-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Ground: `./__fixtures__/empty/`, which lays `blob` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx blob`, which answers exit 0.

Standard output:

```text
0	blob
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### empty-on-linux

a file with no byte takes no block

Case file: `programs/du/cases/empty-on-linux.spec.yaml`

- Runs on ubuntu-24.04, as a case of the Linux kernel alone.
- Ground: `./__fixtures__/empty/`, which lays `blob` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx blob`, which answers exit 0.

Standard output:

```text
0	blob
```

Status:

- ubuntu-24.04: attested by runner `e323a462` on Ubuntu 24.04.5 LTS, at 2026-12-22T20:23:07Z

### folder-on-darwin

a folder takes no block of its own on a Mac, and each file in it takes its own

Case file: `programs/du/cases/folder-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Ground: `./__fixtures__/tree/`, which lays `kept/notes/one.txt`, `kept/two.txt` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx kept`, which answers exit 0.

Standard output:

```text
8	kept
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### folder-on-linux

a folder takes a block of its own, as does each folder and each file in it

Case file: `programs/du/cases/folder-on-linux.spec.yaml`

- Runs on ubuntu-24.04, as a case of the Linux kernel alone.
- Ground: `./__fixtures__/tree/`, which lays `kept/notes/one.txt`, `kept/two.txt` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx kept`, which answers exit 0.

Standard output:

```text
16	kept
```

Status:

- ubuntu-24.04: attested by runner `e323a462` on Ubuntu 24.04.5 LTS, at 2026-12-22T20:23:07Z

### missing-on-darwin

a path that is not there is said on stderr, exit 1, in the words of a Mac

Case file: `programs/du/cases/missing-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx nope`, which answers exit 1.

Standard error:

```text
du: nope: No such file or directory
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### missing-on-linux

a path that is not there is said on stderr, exit 1

Case file: `programs/du/cases/missing-on-linux.spec.yaml`

- Runs on ubuntu-24.04, as a case of the Linux kernel alone.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx nope`, which answers exit 1.

Standard error:

```text
du: cannot access 'nope': No such file or directory
```

Status:

- ubuntu-24.04: attested by runner `e323a462` on Ubuntu 24.04.5 LTS, at 2026-12-22T20:23:07Z

### one-block

a file of one byte takes one block of 4 KiB, said in kibibytes before the path as it was given

Case file: `programs/du/cases/one-block.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/one-block/`, which lays `blob` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `du -skPx blob`, which answers exit 0.

Standard output:

```text
4	blob
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, du (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z
