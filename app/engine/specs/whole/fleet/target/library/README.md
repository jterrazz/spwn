# library

These are the original job proposals used by `make library-target`.
The [built-in jobs](../../../../../../../store/machinefiles/README.md) are the ones to launch.
[The engine spec](../../jobs.test.ts) asks for them by their shipped names.

Keep these inputs unchanged to compare refusals with earlier builds. The diagnostic
serves them as a shared source, probes the draft host check, tries each job on
both systems and removes rejected entries from a temporary copy to continue.
The draft uses `vm.resources`, expects unregistered keys and includes a host check
that the guest cannot provide. Its refusal count says nothing about whether an
unmodified built-in job works.

The owner still has to verify FileVault on the Mac that holds a guest's disk.
A check inside that guest cannot establish the host's encryption state.
