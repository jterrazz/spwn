# ADR-042: A rebuild keeps the original disk through the first boot

**Status:** Proposed
**Date:** 2026-12-19

## Context

A rebuild keeps a machine's id and the time it was made. Those two values identify the creation that owns the followed file and its nightly hour. The disk changes. A different guest can take any of the names involved, even between two attempts. Inventory reads and upkeep can withdraw evidence of ownership. Boot and key verification can fail after a move.

## Decision

### Bind each disk to the evidence from its creation

Use the existing guest identities, recorded by the hypervisor at creation and checked without issuing another identity. Record completion and the guest identity for kept machines as well as throwaways. A machine without that evidence cannot authorize a rebuild. Never enroll an existing guest by its name.

Admit only a completed, stopped local image with one exact guest and a matching recorded identity. Exclude machine records. A build records its own guest identity after the clone from its build guest, together with the recipe and system at completion. Fetched images alone participate in automatic image reclamation. Admission is read-only. A missing or withdrawn identity stays ineligible across inventory reads, upkeep and reopening.

If a legacy fetch has no proof, first have the owner inspect and move the unknown guest to a separate, unused name outside the engine while the engine is stopped. Preserve that guest. With the image name vacant, `spwn images update macos` fetches the pinned image again and records its own identity. For a build, use `spwn images build` with its file after setting the old guest aside. Never refresh by signing the disk that happens to be there.

### Switch under the exclusive lock

1. Read the followed file and check space for both disks. Resolve the effective network from the old image and the stored preference. Refuse an incompatible image. Reserve both temporary names against guests and all machine and image records, including incomplete and absent entries. Prove the original before making the replacement.
2. Keep the expected identities in one rebuild call. Check the original and source again at the clone. Only a successful clone can issue the distinct replacement identity. Bind it to the pending claim before resize. A failed make can remove only that proven, stopped guest under its own claim. An uncertain make leaves the guest protected for inspection.
3. Clear the throwaway mark at the original id before stop. The spare carries the original identity and pin. Recheck both records and guests at each move and verify the identity at the destination. Put the pending replacement record under the original id before moving the new disk there. Preserve the id and creation date. Keep the replacement's own identity, completion and resolved network.
4. Publish the old pin under the spare name before boot. Carry the disk checks into boot, guest commands and stop. Only the matching verification context can use a provisional pin. Wait for a zero readiness exit within the Linux boot deadline. Renew the Ed25519 host key through the guest root port. Refuse the previous key on the first read, before publication, login or bridging. Restore the original power state. Commit the new pin and clear the pending operation in one record write.
5. Prove the verified replacement and the stopped spare again. Pass the original identity to conditional deletion, as for rollback of a half-made clone. Confirm removal before retiring the pin and spare record or refreshing SSH files. Only then can the verified replacement recover its requested throwaway mark. Read back an ambiguous mark write and warn when cleanup eligibility is uncertain.

## Consequences

- A failed proof ends permission to mutate. A failed switch keeps both disks protected. A pending claim survives reopening and blocks ordinary start, login and key publication. No new store or record shape is needed.
- Reconcile ambiguous moves and removals with an uncancelled read under the lock. The window shows the engine's safe subject, including observed or uncertain locations and any byte deficit. A confirmed removal followed by a housekeeping failure succeeds with a warning.
- The lock serializes engine operations. Only delete has an expected-identity argument on the hypervisor port. For other operations the machine adapter checks identity immediately before handing off and verifies moves on return. An external writer inside a hypervisor call is outside that lock. Record writes and guest operations are separate. A crash can leave a reserved name or a stopped guest requiring inspection.
- A stopped machine boots briefly. The follow and other creation-scoped history stay attached. Apply the followed file separately, as after creation from a file.
