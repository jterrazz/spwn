# A grant is asked at this Mac every time, and a revoked grant stops the next delivery

- Owed by: the run in the new engine's test account (REAL). Lot S4-13b wrote the adapters it needs, the sheet of this Mac with Touch ID and the login keychain, proved on fakes and on a throwaway keychain file in a macOS guest; the sheet seen and the finger on it are this case's alone. Step 3 needs a throwaway Linux machine that Spwn made.
- Where: a real Mac, in the test account of the new engine, never an account of the owner.
- Given: Spwn Next open in that account; one machine of this Mac, `build`; the vault keeps `deploy-token`.
- Do: run `spwn-next vault grant deploy-token --to build` and accept at this Mac; revoke it with `spwn-next vault revoke deploy-token --from build --yes`; grant it again and decline; then start `build` once granted, and once revoked.
- Expect:
    1. Each grant shows the sheet of this Mac, naming the machine and the secret and saying that the value goes in the machine's memory until revoked, with Touch ID or the account's password, and never rides an earlier answer.
    2. Declined, the grant is refused with the sentence of `vault.presence-refused`, and the listing shows no grant.
    3. Granted, `build` holds the value in the file the answer names, at once and after each start by Spwn, still there a minute after a login to `build` opened and ended, and `spwn-next vault list` says it is ready on the machine; revoked, the file is gone at once and does not come back at its next start.
    4. From a paired device, every `vault` command is refused with the sentence of `device.here-only`, and the owner is not asked.
- Then: remove the secret; quit Spwn Next.
