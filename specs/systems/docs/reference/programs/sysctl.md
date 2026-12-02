# sysctl

`sysctl -n` of what a meter of a Mac reads, as far as a case has said what it holds: the count of its processors; its load, its three averages between braces; and its memory, one value a line: all of it in bytes, the size of a page, then the pages free, speculative, backed by a file and purgeable. The state's available memory is its free pages, every other count zero. A kernel that is not a Mac's is unproven. It reads nothing of a machine.

Runs on macos.

## Claims

- `sysctl -n hw.ncpu`: unattested on macos
- `sysctl -n vm.loadavg`: unattested on macos
- `sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count`: unattested on macos

## Cases

### hardware

a Mac says its processors, its load between braces, and its memory in bytes and in pages

Case file: `programs/sysctl/cases/hardware.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `sysctl -n hw.ncpu`, which answers exit 0.

Standard output:

```text
8
```

Run 2: `sysctl -n vm.loadavg`, which answers exit 0.

Standard output:

```text
{ 1.62 1.83 1.98 }
```

Run 3: `sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count`, which answers exit 0.

Standard output:

```text
17179869184
16384
131072
0
0
0
```

Status:

- macos: pending, no real run attested it
