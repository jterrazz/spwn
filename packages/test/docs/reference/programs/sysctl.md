# sysctl

`sysctl -n` of what a meter of a Mac reads, as far as a case has said what it holds: the count of its processors; its load, its three averages between braces; and its memory, one value a line: all of it in bytes, the size of a page, then the pages free, speculative, backed by a file and purgeable. The state's available memory is its free pages, every other count zero. A kernel that is not a Mac's is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `sysctl -n hw.ncpu`: attested on macos
- `sysctl -n vm.loadavg`: attested on macos
- `sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count`: attested on macos

## Cases

### hardware-seeded-on-darwin

a Mac says its processors, its load, and its memory, as far as its counters go

Case file: `programs/sysctl/emulated/hardware-seeded-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `hardware` as `{"hardware":{"data":{"size":79475671040,"used":40476139520},"kernel":"Darwin","load":[0.34,0.61,0.65],"memory":{"available":613629952,"total":8589934592},"processors":6,"received":19880624792,"root":{"size":79475671040,"used":12639047680},"written":648314198016},"power":{"battery":false,"onBattery":false,"percent":0}}`.

Run 1: `sysctl -n hw.ncpu`, which answers exit 0.

Standard output:

```text
6
```

Run 2: `sysctl -n vm.loadavg`, which answers exit 0.

Standard output:

```text
{ {{decimal:4-5}} {{decimal:4-5}} {{decimal:4-5}} }
```

Run 3: `sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count`, which answers exit 0.

Standard output:

```text
8589934592
16384
{{integer:1-10}}
{{integer:1-10}}
{{integer:1-10}}
{{integer:1-10}}
```

Status:

- macos: attested by runner `98f1c968` on macOS 26.6.2, at 2026-12-02T14:10:00Z
