# The head of the book is a login keychain item of its own, and a locked keychain checks nothing

- Where: a real Mac, in the test account of the new engine, never an account of the owner.
- Given: Spwn Next open in that account; one device paired with a test key.
- Do: read the account's login keychain with `security find-generic-password -s spwn-next.device-book`; lock the keychain with `security lock-keychain`; run `spwn-next devices list`; unlock it; run it again.
- Expect:
    1. The head is one generic password item under the service `spwn-next.device-book`, holding the generation and the digest, and no vault secret shares it.
    2. Locked, the list says the book is not checked and lists no trusted device; `spwn-next devices forget` is refused with the sentence of `device.unchecked`.
    3. Unlocked, the device is listed again, with no pairing redone.
    4. The item's value replaced by hand with one that holds no generation and digest, the list says the book is not checked, and lists no trusted device.
- Then: forget the device; quit Spwn Next.
