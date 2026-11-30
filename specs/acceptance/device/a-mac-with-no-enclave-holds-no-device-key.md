# A Mac with no Secure Enclave holds no device key and pairs nothing

- Where: a throwaway macOS guest made for the proof, which has no enclave; deleted pass or fail.
- Given: Spwn Next installed in the guest, never opened.
- Do: open Spwn Next; run `spwn-next devices show`; run `spwn-next devices pair phone --key '<a public key line of a test key>'`.
- Expect:
    1. `devices show` prints no fingerprint for this Mac.
    2. The pairing is refused, exit 1, with the sentence of `device.no-key` and its repair, and the book stays empty.
    3. No file of a device key is written, and none kept from before is changed.
- Then: delete the guest.
