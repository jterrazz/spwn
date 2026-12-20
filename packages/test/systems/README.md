# Test systems

These cases describe how the emulator should answer and record which answers a real system has confirmed.

| Question | Read |
| --- | --- |
| Which programs and states are modeled? | [Generated reference](../docs/reference/README.md) |
| Where does a case live? | [Program cases](programs/) and [kernel cases](kernel/) |
| What ran on a real system? | [Attested rows](attested/) |
| What still needs evidence? | [Pending cases](pending.txt) and [unattested scenarios](unattested.txt) |

## Owns

- Inputs and expected answers for the [emulator](../double/README.md).
- Evidence for the exact cases run on each system and the lists of remaining gaps.

## Never

- Treats a result on one system as an attestation on another.
- Carries an attestation forward after the case bytes change.

## How does a case become evidence?

1. Exercise the case on the model. Check the expected result and the state it leaves.
2. Run the corresponding real proof in the intended environment.
   `make systems-real` exercises one Git identity case in an Ubuntu container
   on a marked Linux bench. It does not attest the other programs.
   `make kernel-cases` has its own guest restrictions. See [the targets](../../../Makefile).
3. Check [the attestation reader](../double/src/attested.ts). A row identifies the
   path and content of a case for that system. A scenario needs every case that
   exercises it there to be attested.
4. Reconcile the pending and unattested lists with those results. Regenerate the
   [reference](../docs/reference/README.md) and check [the documentation spec](../specs/emulator/docs/).

A model can cover more than a real run has exercised. For example, the
[pending cases](pending.txt) include an HTTP health check and signed-in port
sharing. A passing model test alone cannot establish that a real listener
answered or that an account could publish the port.
