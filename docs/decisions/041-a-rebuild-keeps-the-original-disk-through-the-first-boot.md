# ADR-041: A rebuild keeps the original disk through the first boot

**Status:** Proposed
**Date:** 2026-12-16

## Context

A rebuild needs the current machine's name for its new disk. Boot and key verification can fail after that name changes hands. The owner needs both disks if the switch fails.

## Decision

Resolve the network the original would boot on. Refuse an image that cannot run there. Make a stopped, kept replacement beside the original. Clear the original’s throwaway mark at its current id before stopping it. Move the original to a free name and keep it through the replacement's first boot. Keep the original creation identity on the replacement so its Machinefile and nightly hour stay attached. Pin the replacement through the hypervisor. Return a previously stopped machine to that state. Remove the old disk only once verification succeeds. Restore the requested throwaway mark only after removal commits.

## Consequences

- A rebuild requires free space for the full second disk and may briefly boot a stopped machine.
- After a failed move or removal, read the guest names under the same lock even if cancellation was requested. Report observed locations or uncertain candidates. A removal confirmed despite a housekeeping error succeeds with a warning. The engine never removes either to recover from a failed switch.
- Record writes and guest renames are separate operations. An interrupted switch can leave a reserved name or a stopped guest needing inspection.
- All history keyed by creation stays attached. The owner must apply the followed file separately, as after creation from a file.
