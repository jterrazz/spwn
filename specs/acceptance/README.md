# acceptance

The built program on a real machine, story by story, before a release.

## Owns

- Scenarios that require the built programs and an isolated test account.
- [The pending list](pending.txt) of stories awaiting evidence from a real run.

## Never

- Imports product code to stand in for the built app or CLI.
- Uses a person's Mac, account, devices or credentials as a fixture.
- Treats a successful build or an in-memory test as a completed acceptance run.

## Which scenario should I read?

| Boundary                          | Scenarios                               |
| --------------------------------- | --------------------------------------- |
| A Mac staying awake               | [Awake](awake/)                         |
| Two installations sharing a Mac   | [Installation isolation](beside-today/) |
| Pairing and local grants          | [Device](device/) and [vault](vault/)   |
| A signed upgrade                  | [Engine](engine/)                       |
| Boot, network and guest placement | [Hypervisor](hypervisor/)               |

Read the specific scenario before choosing an environment. If the required system
or permission is unavailable, keep the case pending. Record what was actually observed
and which build ran before treating a scenario as proved.
Run these stories by hand before release. The [normal checks](../../docs/guides/test.md)
do not run them. The [ceiling](../architecture/ceilings.txt) counts pending
entries. It checks neither the evidence nor whether every story has an
entry. The inline cases below are separate. Remove a listed story from
`pending.txt` only after it passes on its named system.

[Measuring the footprint](beside-today/measure.sh) also needs a disposable
macOS VM. It requires noninteractive admin access for tracing and uses
stand-ins for account tools. Keep real credentials out of the guest.
Its default phases last 30 minutes idle and five minutes each for the
two active phases. Use [the weight checks](../../docs/guides/test-on-a-real-system.md#which-measurements-count)
for the separate size, startup and memory budgets.

## Which app owns the permissions?

This case still needs a logged-in session in a disposable macOS VM.
The [Next channel](../../packages/core/kernel/program/channels.ts) gives Spwn Next
the bundle identifier `sh.spwn.next`. The [acceptance spec](../../apps/engine/specs/whole/acceptance/acceptance.test.ts)
checks that name. It cannot establish which process macOS attributes a request to.

A narrower test on 2026-11-30 used a disposable macOS 26.6.2 guest
(25G83). An app launched over SSH started a child. For that chain,
`tccd` attributed the child's Accessibility and Screen Recording preflight
reads to `com.apple.sshd-keygen-wrapper` and returned its grants. Neither
Spwn's grants nor a child disclaiming its parent were tested. Those two
reads over SSH cannot establish the app's consent.

1. Launch Spwn Next from Finder or with `open -a` in the logged-in
   session. Run `spwn-next permissions list`. Save each state and reason.
2. Run `spwn-next permissions ask` with each exact name below, quoted.
   Check the pane that opens. A row already reported as granted can
   refuse the request. Opening a pane gives no permission.
3. Exercise each choice by hand in the guest. Record whether Spwn Next
   appears in that pane and compare the list before and after the
   [desktop report](../../packages/core/engine/permissions/README.md).
4. Inspect `log show --predicate 'process == "tccd"' --info` for the
   test interval. For each observable read record whether `sh.spwn.next`,
   the engine or a launcher is responsible. Correct any app attribution
   contradicted by that evidence. Leave unobserved cases pending.

### What should the report say?

Without a report, expect `not-read`. Match each row to the
[desktop control](../../apps/desktop/native/README.md#when-does-macos-ask-for-access).

| Name          | Pane and observation                                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local Network | In Privacy & Security, Local Network, check the switch after asking. An allowed probe can report `granted`. A blocked or unreachable probe can still read `not-read`. |
| Open at login | In General, Login Items, check registration and approval. Compare with the refreshed report from a release build.                                                     |
| Notifications | Compare the Notifications list before and after **Allow**. The app can be absent until it asks. Record authorization or refusal.                                      |
| Touch ID      | On capable hardware with an enrolled finger in Touch ID & Password, compare the reported state. An unavailable reader cannot prove a grant.                           |

## What else needs a real Mac guest?

### Can a change of case cross a link?

Use a disposable project on **case-insensitive APFS**. Put a link named
`Out` there to a separate test folder with a sample Machinefile. Record
the built program's output and status for `spwn machinefile plan --on dev out/Machinefile`
with a test machine named `dev`. A person who names a file is given it
[wherever it is](../../packages/core/machine/machinefile/README.md#which-file-will-spwn-read).
Require the plan to say, for each of `Out`, `out` and `OUT`, that a link
leads out and which file it read. Then check the file adapter's reads and
writes through `out/`, `OUT/` and `oUt/`. Require a [file refusal](../../packages/core/engine/system/contract/errors.ts)
(`system.link` or `system.no-folder`) for each from the adapter and evidence that it made **no read
or change** outside the project. A different failure proves nothing.
A case-sensitive Linux run cannot settle this.

The analogous agent case is deferred with the [agent draft](../../product.yaml).
On the same volume, `agents/Neo/agent.yaml` must keep its bytes when
addressed as `neo`. The proposed show and confirmed delete operations
should report `agent.not-found`, and list and discard through `agents/neo`
should report `system.no-folder`. Save each status and output when
those commands exist.

### Does authorization stay with one plan?

This manual case is pending. Use an isolated test account in a disposable
macOS VM, logged in as an administrator whose `sudo` normally requires
a password. Start with no valid ticket. Start the engine from the app. Use a [plan with two admin steps](../../packages/core/machine/machinefile/specs/machinefile/root/)
whose results are distinguishable. Record each result separately.

For a host `machinefile apply`, the [plan child](../../packages/core/engine/system/README.md#who-can-run-an-administrator-step)
asks once with `sudo -A -v` and uses `sudo -n --` for each supervised step.
It tries `sudo -k` on exit. A crash or failed cleanup can leave a ticket
that [no other process can use](../../packages/core/engine/system/README.md#who-can-run-an-administrator-step).

1. Before either step runs, expect one app dialog naming both steps and their
   commands. On approval, both run as root in order with no second prompt.
2. While the plan is active, check that `sudo -n true` fails **from the engine**
   and independently **from another terminal**. Neither may use the child's rights.
3. After normal completion, `sudo -n true` must fail in the original session.
   Repeat after a failure in the second step and after interruption with Ctrl-C.
4. Refuse the request. Check that neither step ran and the same session has no rights.
5. In a separate run, forcibly terminate only the disposable plan's child.
   Before and after restarting the engine, check that `sudo -n true` fails in
   the original session. Record this separately from an orderly interruption.
6. Where the test guest supports it, record whether Touch ID can answer
   with `pam_tid` enabled for `sudo` and what happens without it.

Keep each command, exit status and relevant `sudo` output with the case.
Exclude passwords and private data from the record.

Compare the observations with the [root cases](../../packages/core/engine/system/specs/root/)
and [what a killed child leaves](../../docs/decisions/011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md#consequences).
Passing tests on doubles cannot attest to the lifetime of a real authorization.
