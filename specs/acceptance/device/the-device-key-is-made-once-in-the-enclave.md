# The device key is made once, in the Secure Enclave, and only its blob opens it

- Where: a real Mac with a Secure Enclave, in the test account of the new engine, never an account of the owner. A throwaway macOS guest answers a virtual enclave: its run proves the key is made once and kept (`apps/engine/__tests__/enclaving.test.ts`), never the hardware.
- Given: Spwn Next never opened in that account; a build whose device key is the enclave's.
- Do: open Spwn Next; run `spwn-next devices show`; quit it; open it again; run `spwn-next devices show` again.
- Expect:
    1. The first `devices show` prints this Mac's fingerprint, `SHA256:` and 43 characters, and no key.
    2. The second prints the same fingerprint: the key was made once and kept.
    3. The file the key is kept in holds the SHA-256 of the key's public point and the enclave's wrapping after its length, of mode 0600, owned by the account, and no private half; copied to another Mac, it signs nothing there.
- Then: quit Spwn Next; delete the account's Spwn Next folders.
