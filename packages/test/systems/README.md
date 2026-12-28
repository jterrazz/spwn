# Test systems

These cases describe how the emulator should answer and record which answers a real system has confirmed.

| Question | Read |
| --- | --- |
| Which programs and states are modeled? | [Generated reference](../docs/reference/README.md) |
| Where does a case live? | [Program cases](programs/) and [kernel cases](kernel/) |
| What ran on a real system? | [Attested rows](attested/) |
| What still needs evidence? | [Pending cases](pending.txt) and [unattested scenarios](unattested.txt) |
| What is compared by shape alone? | [Shaped answers](shaped.txt) |

## Owns

- Inputs and expected answers for the [emulator](../double/README.md).
- Evidence for the exact cases run on each system and the lists of remaining gaps.

## Never

- Supplies product code. Tests load the data through
  [packageData](../case/own.ts) and the [kernel loader](../case/kernel.ts).
- Treats a result on one system as an attestation on another.
- Carries an attestation forward after the bytes of the case or of its
  fixture change.

## How do I write a case?

The [model checks](../specs/emulator/system/cases.test.ts) exercise
33 program models. The systems have different capabilities. Each case
runs on every modeled system with the required program and kernel.
Each scenario needs a case. Keep models independent and share their
state. An uncovered command can cause a refusal even if its caller
would accept a nonzero exit.

- Write one behavior in `programs/<program>/cases/*.spec.yaml`. The
  [reader](../double/src/case.ts) takes every one. Use
  `-on-linux` or `-on-darwin` before `.spec.yaml` for a kernel restriction.
- Start with a fixture beside the case. Each case gets fresh state.
  List the arguments after the program in each run, separated by
  whitespace. There is no shell quoting. Quote YAML text that would
  read as a number, boolean or null. Include at least one run. Use
  whole numbers for exit codes.
- Supply `HOME=$WORKDIR` followed by exactly the variables the program
  declares. Tart uses `TART_HOME=$WORKDIR/.tart`. In `serve`, start a
  named model before the runs or use `given` with JSON for a known
  state. The emulator checks that write.
- For a root command, put the case under `sudo` and start its command
  with `-n`. Only a modeled root scenario can answer.
  A password prompt is never part of a case. Use disposable guests
  for real checks. Do not send privileged commands to the Mac attestation test.

The [comparison](../double/src/verify.ts) checks exit status and both
streams. Use `$WORKDIR` for the home. Text must match except for
recognized placeholders such as `{{iso8601}}` for UTC to the second,
or numeric and device fields with optional width and padding.
For a `keyed` scenario both the emulator and the real
[attestation comparison](../double/src/attest.ts) read JSON members
in any order. The order of a list still counts.

## How does a case become evidence?

1. Exercise the case on the model. Check the expected result and the state it leaves.
2. Run the corresponding real proof in the intended environment.
   `make attest-linux` asks the real programs of a throwaway Ubuntu container
   every case in its [list](../specs/oracle/attest/__fixtures__/ubuntu/cases.txt).
   `make kernel-cases` has its own guest restrictions. See [the targets](../../../Makefile).
3. Check [the attestation reader](../double/src/attested.ts). A row identifies the
   path and content of a case for that system. A scenario needs every case that
   exercises it there to be attested.
4. Reconcile the pending and unattested lists with those results. Regenerate the
   [reference](../docs/reference/README.md) and check [the documentation spec](../specs/emulator/docs/).

A model can cover more than a real run has exercised. For example, the
[pending cases](pending.txt) include signed-in port sharing. A passing model
test alone cannot establish that an account could publish the port.

### What counts as a real run?

Use the result of the designated guest. If a double disagrees,
investigate the mismatch. Never copy a model's own answer into evidence.
The [attestation test](../specs/emulator/system/home.test.ts)
checks the hash of the case file. The reader also compares the hash of the
files the case starts from and the release with the system. It cannot
authenticate the runner. A case stays pending until every applicable system
has a matching row. If any case for a scenario on a
system lacks a matching row, that scenario remains unattested there.

Three commands make a real run.

- On any Linux with Docker, `make attest-linux` builds a pinned Ubuntu 24.04
  image and starts [one container](../specs/oracle/attest/__setup__/container.ts)
  with no network, nothing of the host mounted and an ordinary user. It needs
  no marker. It starts the listeners a case asks for, and writes
  `.artifacts/attest/ubuntu-24.04.yaml`. The programs come from Ubuntu's
  archive at the day its [Dockerfile](../specs/oracle/attest/__fixtures__/ubuntu/Dockerfile)
  names, so a new version is a change of that file. CI runs it on every pull
  request but one that [changes only folders it never reads](../../../.github/release/touched.sh).
  The container goes when the run ends, however it ends.
  The order of several listeners changes from one container to the next, so a
  case of `ss` starts one, and [one test](../specs/oracle/attest/linux.guest.test.ts)
  compares three whatever their order.
- On the designated marked guest, `make attest` runs the cases that
  `.artifacts/attest/ask.txt` names, one path a line. It writes `rows.yaml`
  for the cases that agree and `findings.txt` for the others. For a case that
  asks, it [lays](../specs/oracle/attest/__setup__/laid.ts) a listener at the
  loopback of the guest alone and, on a Mac, a process that holds the lock of a
  machine. Both end with the case. Every program runs with npm's notice of a new
  version turned off, since it depends on the day and the network.
- On the marked Mac guest, `make attest-mac` compares
  [what no case can hold](../specs/oracle/attest/mac.guest.test.ts): the Mac's
  shaped answers, the page counts of `sysctl` against `vm_stat`, and a folder
  `du` cannot read.

### When does a real run refuse to start?

[Everything missing](../double/src/asked.ts) is named at once, before any
program starts, and the command fails. An empty run never passes.

- The marker is absent, does not name a throwaway guest, or names a guest of
  another system.
- The request is absent, names no case, names one twice or an unknown one.
- A case belongs to another system, needs the administrator, asks a shell or
  another program that starts any program, needs one that is not installed,
  or starts from a `serve` entry the runner cannot supply.
- The caller is the administrator, or `packages/test` has a change that no
  commit holds, or its cases have a file that git ignores.
- An earlier run left its answers. Remove them first.

Each case gets a new home that holds its fixture, its own variables and a
limited PATH. The home is removed when the case ends or the run is stopped.
It is a fresh folder, not a confinement. A mismatch fails the command, prints what the program said and
leaves no row for that case. Replace any previous row for the case in
`attested/<system>.yaml`. The runner does not create the guest.

### What did the Ubuntu bench confirm?

On Ubuntu 24.04.5, the [rows](attested/ubuntu-24.04.yaml) include a TCP
probe against a real loopback listener, the GitHub CLI in a signed-out
home, three npm cache paths and a processor count. The comparison used
a separate temporary working directory as each command’s home, a clean
environment and the named cache fixtures. The listener bound the address
and port in the case. Only the processor count used CPU affinity
(`taskset -c 0,1 nproc`). The unrestricted bench reported 16.

The signed-out GitHub result alone cannot confirm the rejected login case.

### What did a Mac outside a guest confirm?

One [macOS row](attested/macos.yaml), `curl` and a server that never answers, comes from a Mac in use, not
from the marked guest. `/usr/bin/curl` asked a listener of the run's own, at
the loopback alone, from a temporary home. The row names no computer. The
next run of `make attest` on the marked guest replaces it.

### What stays listed, and why?

| Answer | Why no real run attests it |
| --- | --- |
| `tailscale`, on both systems | It needs the service, and an account for a share. No run signs in. |
| `launchctl list` on macOS | A real Mac always lists jobs of its own, so the model's empty list has no real twin. |
| `lsof` on macOS, for `*` | A real run opens nothing beyond the loopback of its guest. Both loopbacks and the silence have rows. |
| `gh api user` on Ubuntu | A refused token needs GitHub, and the container has no network. |
| `npm whoami` on Ubuntu | The container has no network, and Ubuntu's own npm 9.2 uses other words. |

### Which lists constrain a change?

Keep [pending cases](pending.txt) and [unattested answers](unattested.txt)
in sync with the evidence. Both have [ceilings](../../../specs/architecture/ceilings.txt),
as do [declared programs](declared.txt) and [typed replies](typed.txt).
[Shaped answers](shaped.txt) are no debt: their values are the machine's own,
such as a load or a byte count, so no case can hold them. Each has
[one comparison](../specs/__setup__/shapes.ts), which the
real runs apply to the model and the real program. A machine still counts
them as unattested.
Only listed stand-ins are allowed. A stand-in cannot replace a reserved
host program or another model. The typed list records past gaps in
account, storage and install tests. It cannot prove a command works today.

## What can a model leave out?

### Files, users and packages

A [modeled command](../double/src/condition.ts) sees the state left by
previous runs. An unnamed owner defaults to the machine user. Use a
named account for any other owner. File and directory defaults are
`0664` and `0775`. The state also holds accounts, locks, named packages
and versions, service activity and startup, and port mappings. Check
[effect tests](../../../docs/guides/test.md#what-does-an-effect-case-prove)
and [extension tests](../../../core/engine/__tests__/extensiontest/) for their
use of these values.

| Model | Limit |
| --- | --- |
| [APT](../double/src/programs/apt-get/program.ts) | An ordinary user receives a lock error. Root can install a held package with no pending upgrade. A missing or older package is refused. No archive lookup or installation progress is simulated. |
| [Homebrew](../double/src/programs/brew/program.ts) | The Mac lists casks. Installation and root use are outside the model. |
| [Store methods](../../../core/machine/plugin/README.md) | No Bun installer or general script runs here. Reading a path can use modeled files. |
| [Git configuration](../double/src/programs/git/file.ts) | A missing key on read or unset can refuse the run. Do not expect the real program's silent exit status. |
| [Git copies](../double/src/programs/git/program.ts) | With hooks disabled and only HTTPS and SSH allowed, cases cover refused `ext::` and `file://` transports, a nonempty destination and a missing copy. An attempted file fetch can leave an empty `FETCH_HEAD`. These cases prove no successful network clone. |
| [Accounts](programs/gh/) | The GitHub and [npm](programs/npm/) account cases cover refused credentials and signed-out users. A Mac attested them; Ubuntu's rejected and npm cases remain pending. A successful answer can come from test state. Never supply real sign-in data. |

### Listeners and sharing

- [Tailscale](../double/src/programs/tailscale/program.ts) starts
  signed out. A `signed-in` process sets a modeled node name. It
  does not check the Linux operator or join a tailnet. The signed-in
  cases are pending. Logged-out and empty-share checks on Linux do
  not establish the corresponding behavior on a Mac.
- Shares need a signed-in node and loopback target. A second share
  on the same port is refused. Funnel accepts HTTPS on 443, 8443
  and 10000. Serve also supports HTTP. Removal must match both
  verb and scheme. This is no proof that an external share was
  published or withdrawn.
- A `listening` process specifies `ADDRESS` and `PORT`. Add `STATUS`
  for HTTP. Without it, the listener takes a request and never answers. The runners start these listeners, a guest's at the loopback
  alone. They do not reproduce a guest's own services in the model. The
  [Linux listing](programs/ss/) is compared on Ubuntu and the loopback of the
  [Mac listing](programs/lsof/) on a Mac. Without listeners `lsof` exits 1
  with empty output. Check user visibility separately.
- [HTTP](../double/src/programs/curl/program.ts) uses `127.0.0.1`
  with an explicit parsed port. A 2xx response succeeds, 4xx or 5xx
  gives exit 22 and other statuses can be refused. A listener without
  `STATUS` gives exit 28, the end of the five seconds. The model answers
  at once: only a real run waits for them. The Ubuntu
  [TCP probe](../double/src/programs/nc/program.ts) needs a modeled
  loopback listener on a canonical decimal port from 49152 to 65535
  except 57000, 60177 and 60179. An absent listener is outside both
  models. The `.invalid` failures and `true` have separate evidence.
  The Ubuntu TCP listener has a real loopback row. Separate loopback HTTP servers
  returned 200 and 503 for the cases on each system, and one that never answered was
  given up between 5,000 and 5,999 milliseconds. The Mac's `nc` is outside this model.

### Mac jobs, power and guests

- [The power model](../double/src/programs/pmset/program.ts) has
  evidence for a Mac without a battery. It cannot establish the
  battery identifier, charge display or presence of a lid on a laptop.
  The two [caffeinate cases](programs/caffeinate/) have Mac rows.
  The model checks positive whole seconds and a positive process ID
  for `-w`. It returns silently without simulating the actual wait for
  timeout or process exit.
- The [job list](programs/launchctl/) cannot represent the system's
  own jobs. Its case is pending. Seeded `bootout` cases cover
  another user's domain (1), a GUI domain unavailable over SSH
  (125) and a missing user-domain job (3). Only a matching GUI
  job can be removed in the model. The login-window
  [defaults case](programs/defaults/) has a row from a guest that logs an
  account in. A guest without automatic login can disagree.
- [Tart](../double/src/programs/tart/program.ts) has rows for
  every case, its machines held or not. A `held` process locks an existing machine by `MACHINE`. It cannot
  boot a guest. Normal or bridged starts, a successful command inside
  the guest and a leased address are outside this model. An IP query
  can report no address even with `--resolver arp`. No test here
  establishes which resolver finds a bridged guest.

### Hardware and disk readings

- [A seeded case](programs/sysctl/cases/hardware-seeded-on-darwin.spec.yaml) can check formatting
  without predicting real counters. The Mac models available memory
  as free pages and zeroes the other three counts. It has no `vm_stat`
  model, and a real run holds the four counts to that program's. Registry
  and network output represent selected devices and interfaces, compared
  by shape.
- The Ubuntu [processor count](programs/nproc/) was checked with the process
  limited to two CPUs. Linux [kernel readings](programs/cat/) are compared by shape.
  Load changes, memory output covers just three
  lines, and the disk and network records are examples. A guest
  can have different processors, partitions and interfaces. The
  [clock](programs/date/) uses UTC and a missing moment is refused.
- [Filesystem reports](programs/df/) give one volume per request.
  The Mac data and root cases use seeded values. The Linux root case
  is compared by shape. Device names and space counters depend on the guest.
- [Disk usage](../double/src/programs/du/program.ts) measures paths
  from the modeled working directory in 4 KiB blocks. It counts a block
  per folder on Linux and none on macOS. Cases cover a file, a folder and
  a missing path on each system. The real runs compare a folder its user
  cannot read: a Mac gives it no size when it is the one asked for.
