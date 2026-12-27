# A Mac with no Secure Enclave holds no device key and pairs nothing

- Where: a macOS machine whose Secure Enclave answers that it has none, made for the proof and deleted pass or fail. The throwaway guests of the lab answer a virtual enclave and make a key, so none of them runs this story; the engine's tests prove it by the door's answer (`packages/core/engine/engine/specs/engine/devices/key.test.ts`).
- Given: Spwn Next installed in the guest, never opened.
- Do: open Spwn Next; run `spwn-next devices show`; run `spwn-next devices pair phone --key '<a public key line of a test key>'`.
- Expect:
    1. `devices show` prints no fingerprint for this Mac.
    2. The pairing is refused, exit 1, with the sentence of `device.no-key` and its repair, and the book stays empty.
    3. No file of a device key is written, and none kept from before is changed.
- Then: delete the guest.
