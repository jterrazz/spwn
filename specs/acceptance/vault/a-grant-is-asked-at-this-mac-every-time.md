# A grant is asked at this Mac every time, and a revoked grant stops the next delivery

- Owed by: lot S4-13b, which writes the real adapters, the sheet of this Mac with Touch ID and the login keychain; this build has neither, so the case cannot pass before it lands.
- Where: a real Mac, in the test account of the new engine, never an account of the owner.
- Given: Spwn Next open in that account; one machine of this Mac, `build`; the vault keeps `deploy-token`.
- Do: run `spwn-next vault grant deploy-token --to build` and accept at this Mac; revoke it with `spwn-next vault revoke deploy-token --from build --yes`; grant it again and decline; then start `build` once granted, and once revoked.
- Expect:
    1. Each grant shows the sheet of this Mac, naming the machine and the secret, with Touch ID or the account's password, and never rides an earlier answer.
    2. Declined, the grant is refused with the sentence of `vault.presence-refused`, and the listing shows no grant.
    3. Granted, `build` receives the value when it starts; revoked, it receives nothing at its next start.
    4. From a paired device, every `vault` command is refused with the sentence of `device.here-only`, and the owner is not asked.
- Then: remove the secret; quit Spwn Next.
