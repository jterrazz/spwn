# ADR-042: Keep is available and Rebuild waits for identity-bound hypervisor ports

**Status:** Accepted
**Date:** 2026-12-19

The owner accepted this decision without comment on 2026-12-19.

## Decision

Ship `machines.keep`. It only clears the throwaway mark on the existing machine record. Repeating it leaves the machine unchanged. The window asks for a yes on a known local guest.

Close `machines.rebuild` until HV-IDENTITY and a new rebuild review establish the guarantees below. The command remains recognizable so a saved command can explain the closure. The only handler returns `machine.rebuild-unavailable` (exit 2) with the sentence “Rebuild is not available yet.” and names what works instead: a new machine from the same Machinefile. It has no host, record reader, Machinefile reader, operation or replacement callback. The former exact typed confirmation grants nothing. A paired Mac cannot route this command.

The window disables Rebuild, including in the menu, Find and Machinefile fixes. Neither the engine adapter nor the demo can run it. The native process refuses it before opening a connection. A pending replacement left by an earlier build still cannot start, dial or publish a pin. Inspect such disks and preserve their records.

The previous design and its regression cases remain in Git at `920e0f1da5`. A machine-level lock serializes engine calls. It cannot reserve a guest name inside a hypervisor operation or turn a later observation into proof of creation. Remove the executable switch and its provisioning hooks. Reopening requires a separate change.

## Round 6 evidence and the HV-IDENTITY contract

The judge used disposable guests, records and injected failures. Each trace below is a required regression case before reopening.

### 1. Creation, handoff and cleanup

After create returned a system, the judge moved `rebuild-new` to `actual-clone` and moved an unrelated `other` into its place. Issuing identity by name enrolled the unrelated guest. Success resized and booted it as `dev` and removed the original. A disk-full failure instead deleted the unrelated guest during rollback. The real clone adapter on a fake runner also requested deletion by name after a failed clone or random MAC assignment when a different guest occupied the name. Loss of the original proof during issuance still allowed resize.

Create must take the expected source identity and a vacant destination claim. It must return the new disk identity directly. Bind the clone, MAC setup, identity issuance and every partial-failure cleanup to the created disk through handoff. Never issue ownership from a later lookup of a reusable name. Recheck the claim and participating disks before resize or rollback. Leave uncertain disks protected and report their possible locations.

### 2. Every power transition and mutation

Substitution during the asynchronous hypervisor keep step redirected a source clone, initial hard stop, both renames and an ordinary boot after outer checks had passed. A private macOS boot then lost identity. A refused exec still led to a stop by name. Losing proof at the last lockdown marker allowed both stop and LAN boot. Replacing `dev` after the private stop let the new occupant reach `en0` under the previous disk’s proof. A second boot with shares has the same gap.

Check the expected identity at the actual mutation, including after internal waits. Require conditional resize, rename with destination exclusion, stop, boot, exec and delete. Cover retries, cancellation, fallback stops, guest root commands and both private and bridged or shared boots. Bind the lockdown marker and its result to that same disk through the second boot. A lost proof ends permission for all subsequent actions, including cleanup. A post-move observation alone cannot undo a mutation.

### 3. Deletion and an unknown outcome

The judge moved `rebuild-old` to `inspect` immediately before conditional delete. The port refused and the journal contained no delete. With readable identity the switch found the original. With unreadable identity at `inspect`, it reported success, retired the spare record and pin, restored the replacement’s throwaway mark and gave no recovery warning.

Conditional deletion must distinguish confirmed removal of the expected disk, a surviving disk and an unknown outcome. Both explicit deletes did reject a substitution inside the port. Preserve that protection. A vacant old name plus an unreadable, empty or throwing identity lookup cannot prove removal. Keep the spare record, pin and both protections across reopen and report uncertainty. Test a genuine removal followed by a housekeeping failure separately. Only that confirmed removal may commit with a warning.

### 4. SSH and guest programs

Loss of `dev` identity just after start or after the first version query still allowed a dial and five shell commands including installation of the shipped program. The authenticated channel outlived the disk proof. Lockdown’s login proof had the same exposure.

Bind SSH verification, login, Keeper dial and the session to the replacement disk and claim. Guard each shell command on an open connection, including version, staging, write, checksum, swap, discard and rollback after cancellation. Stop issuing commands at the first missing proof. Test loss before dial and on an authenticated session.

### 5. Pin publication and the pending claim

During the first key read the judge cleared only the operation field and returned the original key. Verification fell through to ordinary first boot, wrote that key and requested an SSH rewrite. After reopen both records trusted the same key and the replacement had no pending flag.

Make pin amendment conditional on the exact pending claim, resolved id and replacement identity. Require those proofs through publication and claim retirement. A missing or changed claim during verification must refuse before any first-pin write or SSH rewrite. Reopen and prove that the rejected key never became trusted.

### 6. Operation identity and recovery in the window

At removal the registry labeled both `dev` and its display name `Workshop` as `machines.rebuild every image` with an empty target. The window missed the busy guest. Keep the wide locks for any future switch and publish the resolved machine id and an accurate label separately. Test the busy guard at removal. Carry the safe recovery subject through to the visible result, including suffixed names, uncertain moves and removals, a missing image and the exact missing byte count. Exclude private causes.

## Other conditions for reopening

Retain the prior proofs for typed and unattended refusal, space, positive image evidence after list, show, upkeep and reopen, separate fetched and built provenance, original proof before mutation, temporary names excluding all records, and repeated replacement with fresh identity and completion. Preserve the creation id and date, follow and nightly hour, size, mounts, effective network and power state. Keep both disks protected through boot, zero-exit readiness and distinct-key verification. Keep the original pin through confirmed removal. Test the resolved id with shipped programs and the pending state across reopen. The earlier real SSH cell used a fake guest. A live hypervisor boot and a real network handoff remain unproved.
