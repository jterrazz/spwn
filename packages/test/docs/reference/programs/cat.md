# cat

`cat` of the four files of a Linux kernel a meter reads: the load, the head of the memory, one disk and its partition with what the state wrote, and the loopback and one interface with what it received; every other count a constant. A kernel that is not Linux has no such file, which no case has said, so it is refused.

Runs on ubuntu-24.04.

## Scenarios

- `cat /proc/loadavg`: compared by its shape on ubuntu-24.04
- `cat /proc/meminfo`: compared by its shape on ubuntu-24.04
- `cat /proc/diskstats`: compared by its shape on ubuntu-24.04
- `cat /proc/net/dev`: compared by its shape on ubuntu-24.04

## Cases

### disks

the disks of a Linux kernel and the sectors each wrote, a partition counted again

Case file: `programs/cat/cases/disks.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `cat /proc/diskstats`, which answers exit 0.

Standard output:

```text
   7       0 loop0 52 0 2170 21 0 0 0 0 0 40 21 0 0 0 0 0 0
   8       0 vda 9000 3000 800000 4000 7000 5000 4194304 9000 0 12000 13000 0 0 0 0 0 0
   8       1 vda1 8800 3000 790000 3900 7000 5000 4194304 8900 0 11900 12800 0 0 0 0 0 0
```

Status:

- ubuntu-24.04: pending, no real run attested it

### load

the load of a Linux kernel, its three averages then its tasks and its last process

Case file: `programs/cat/cases/load.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `cat /proc/loadavg`, which answers exit 0.

Standard output:

```text
0.52 0.58 0.59 1/100 1000
```

Status:

- ubuntu-24.04: pending, no real run attested it

### memory

the memory of a Linux kernel opens with all of it, what is free and what is available

Case file: `programs/cat/cases/memory.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `cat /proc/meminfo`, which answers exit 0.

Standard output:

```text
MemTotal:        4021804 kB
MemFree:         3145728 kB
MemAvailable:    3145728 kB
```

Status:

- ubuntu-24.04: pending, no real run attested it

### network

the bytes each interface of a Linux kernel received since it started

Case file: `programs/cat/cases/network.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `cat /proc/net/dev`, which answers exit 0.

Standard output:

```text
Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo:   51200     400    0    0    0     0          0         0    51200     400    0    0    0     0       0          0
  eth0:734003200  500000    0    0    0     0          0         0 20971520  200000    0    0    0     0       0          0
```

Status:

- ubuntu-24.04: pending, no real run attested it
