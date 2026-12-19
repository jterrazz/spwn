# A value is typed in a hidden field and kept in the keychain under the vault's own name

- Owed by: the hidden field, which no lot has written yet, then the run in the new engine's test account (REAL). Lot S4-13b wrote the login keychain, proved on a throwaway keychain file in a macOS guest; this build shows no field, so the case cannot pass before the field lands.
- Where: a real Mac, in the test account of the new engine, never an account of the owner.
- Given: Spwn Next open in that account, from a build that reaches the login keychain and shows the field; the vault empty.
- Do: run `spwn-next vault add deploy-token --kind token`; type a stand-in value in the field this Mac shows; run `spwn-next vault list --json`; read the keychain with `security find-generic-password -s sh.spwn.next -a vault.deploy-token`.
- Expect:
    1. The field hides what is typed, and names the secret `deploy-token`; nothing typed is echoed in the terminal, and the shell history holds the command alone.
    2. The listing names `deploy-token`, a token, granted to no machine, and holds no value.
    3. The keychain holds one generic password item under the service `sh.spwn.next` and the account `vault.deploy-token`, and no item of another tool is read or written.
    4. The field closed with nothing typed, the command is refused with the sentence of `vault.blank`, and nothing is kept.
    5. The keychain locked with `security lock-keychain`, an addition is refused with the sentence of `vault.no-keychain`, and the vault lists nothing new.
- Then: `spwn-next vault remove deploy-token --yes`; the item is gone from the keychain; quit Spwn Next.
