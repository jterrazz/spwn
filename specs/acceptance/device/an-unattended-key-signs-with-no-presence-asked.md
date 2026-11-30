# The device key signs with no presence asked, and a pairing still asks the owner

- Where: a real Mac with a Secure Enclave, in the test account of the new engine, at its screen.
- Given: Spwn Next open in that account; a test public key made for the proof, never one of the owner.
- Do: run `spwn-next devices pair phone --key '<that key's public line>'`; accept the sheet. Run it again for `tablet` with another test key; decline the sheet.
- Expect:
    1. The sheet names the device and its key's fingerprint, never the key, and appears at each pairing.
    2. The seal of the accepted entry is signed with no second prompt: the enclave key is unattended, the owner's presence is the sheet's.
    3. `phone` is listed; the declined pairing is refused with the sentence of `device.presence-refused`, and `tablet` is not listed.
- Then: `spwn-next devices forget phone --confirm phone`; quit Spwn Next.
