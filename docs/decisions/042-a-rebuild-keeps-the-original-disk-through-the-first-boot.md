# ADR-042: A rebuild keeps the original disk through the first boot

**Status:** Proposed
**Date:** 2026-12-16

## Context

A rebuild needs the current machine's name for its new disk. Boot and key verification can fail after that name changes hands. The owner needs both disks if the switch fails.

## Decision

Check the image store for a completed local image and exclude any source with a machine record. Resolve the network the original would boot on. Refuse an image that cannot run there. Reserve both temporary names against all local guests, machine records and image records, including unfinished and absent images. Make a stopped, kept replacement beside the original. Clear the original’s throwaway mark at its current id before stopping it. Move the original to a free name and keep it through the replacement's first boot. Keep the original creation identity on the replacement so its Machinefile and nightly hour stay attached. Publish the old pin under the spare name before the replacement boots. On Linux, wait within the boot deadline until the guest agent runs the readiness probe successfully. Renew the replacement’s Ed25519 host key through the guest root port. Reject the old pin on the first read through the hypervisor, before writing the new pin, proving login or bridging. Return a previously stopped machine to that state. Remove the old disk only once verification succeeds. Restore the requested throwaway mark only after removal commits.

The replacement keeps its unique make token in the existing operation field from the initial claim through the switch. The verification call alone can use its candidate key. A single record write clears the token and publishes that key after successful verification. This requires no new record shape or store.

## Consequences

- Reopening the engine cannot turn a failed or interrupted replacement into an ordinary unpinned guest. Start, login and key publication stay blocked. Both disks remain available for inspection.
- A failed final mark write is checked against the shelf. When the mark cannot be read, warn that it is uncertain and continue to treat the replacement as a possible throwaway.
- A rebuild requires free space for the full second disk and may briefly boot a stopped machine.
- After a failed move or removal, read the guest names under the same lock even if cancellation was requested. Report observed locations or uncertain candidates. A removal confirmed despite a housekeeping error succeeds with a warning. The engine never removes either to recover from a failed switch.
- Record writes and guest renames are separate operations. An interrupted switch can leave a reserved name or a stopped guest needing inspection.
- All history keyed by creation stays attached. The owner must apply the followed file separately, as after creation from a file.
