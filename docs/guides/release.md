# Release

The [Publish workflow](../../.github/workflows/publish.yaml) builds the TypeScript programs and desktop app for ARM64. Only a push of a `v*` tag that passes signing and verification can create a GitHub Release. A manual run builds artifacts and checks their SHA-256 sums with read-only repository access. On main or a version tag it also signs and notarizes. On other branches it uses ad hoc signatures.

## Artifacts

- `spwn-linux-arm64` is the Linux guest CLI. The Linux job also builds the native library the Mac needs to package Linux guest programs.
- `spwn-darwin-arm64` is the CLI exported from the signed release app and verified independently. `Spwn_darwin_arm64.zip` contains that app.
- [install.sh](../../scripts/install/install.sh) downloads `spwn_darwin_arm64.tar.gz` for Spwn or `spwn-next_darwin_arm64.tar.gz` for Spwn Next. Each holds the app’s Contents directory. The script checks the archive against `checksums.txt` before unpacking it and links the CLI under the channel’s name.
- Signed builds also produce `Spwn.app.tar.gz`, `Spwn.app.tar.gz.sig` and `latest.json`. The signature binds the archive to the bundle version. **There is no in-app updater.** These files are published for external verification and distribution.
- `checksums.txt` covers every other release asset. Use `shasum -a 256 -c checksums.txt` in a directory containing all of them.

The workflow verifies pinned archives for both Bun runtimes, Node, pnpm and Rust. A separate read-only job builds the signature verifier from a checked crate and its locked dependencies before the signing preflight. The macOS job builds both channels through the desktop bench scripts. The CLI and engine keep their own entitlements. Each signed bundle must pass deep, strict verification. Every Mach-O must be expected, signed by the specified team with the hardened runtime and a secure timestamp. The workflow notarizes and staples each app before packaging.

## Recovering an interrupted install

A forced termination or power loss can leave the channel’s lock directory behind. If the installer reports a lock, check the terminal that started the install and run `ps -ax` to look for an active installer. Wait if one is running or you are unsure. Inspect the path printed in the error, choosing the matching channel below.

```sh
lock="$HOME/Applications/.Spwn.app.install-lock"
# For Spwn Next use lock="$HOME/Applications/.Spwn Next.app.install-lock"
ls -la "$lock"
```

Only when the install has stopped and the directory is empty, run `rmdir "$lock"` and retry that channel. If the directory contains files or belongs to someone else, leave it in place.

## What the workflow reads

The workflow stores no secret in GitHub. Each job that signs reads the secrets it names from Infisical, through the OIDC token of the job, with `.github/actions/signing-secrets`: the machine identity `studio-ci`, project `studio-ci`, environment `prod`, folder `/spwn`. The project and the folder are the workflow's `SIGNING_SECRETS_PROJECT` and `SIGNING_SECRETS_PATH`. Every value is masked in the log, and a secret a job does not name is never in its environment.

Infisical gives a token to `main` and to a `v*` tag alone. On those two refs the signing preflight fails when a secret is missing, naming the missing ones, and no product is built or released: a tag never ships unsigned. A dry run on any other branch reads nothing and builds unsigned. The Check workflow never signs.

## One-time setup

Both steps are the owner's, once per clone of the secrets.

### The secrets of Apple

Every macOS artifact shipped from `main` or a `v*` tag is signed with a Developer ID Application certificate, with the hardened runtime and a secure timestamp, and notarized by Apple with `notarytool`, by Apple ID. An application is stapled after it is notarized. The certificate is imported into a keychain that the job creates and deletes, with a random password masked in the log.

| Secret                       | What it is                                                                                   | How to make it                                                                                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APPLE_CERTIFICATE`          | The Developer ID Application certificate and its private key, a `.p12` in base64, one line   | Create the certificate in the Apple Developer account (Certificates, type Developer ID Application) from a signing request made by Keychain Access, then export it with its key as a `.p12`; `base64 -i developer-id.p12` |
| `APPLE_CERTIFICATE_PASSWORD` | The password the `.p12` was exported with                                                    | Chosen at the export                                                                                                                                                                                                      |
| `APPLE_SIGNING_IDENTITY`     | The identity codesign signs with: its full name, `Developer ID Application: <name> (<team>)` | `security find-identity -v -p codesigning` on the Mac that holds the certificate; its SHA-1 works too                                                                                                                     |
| `APPLE_ID`                   | The Apple ID notarytool submits as, a member of the team                                     | The email of the account                                                                                                                                                                                                  |
| `APPLE_PASSWORD`             | An app-specific password of that Apple ID, never the password of the account                 | account.apple.com, Sign-In and Security, App-Specific Passwords                                                                                                                                                           |
| `APPLE_TEAM_ID`              | The ten-character team the certificate belongs to                                            | The Membership details of the Apple Developer account; the name of the identity and every signature are checked to carry it                                                                                               |

### The updater key

The key signs the update of the application, `Spwn.app.tar.gz`. The public half is copied into [the release verifier configuration](../../.github/release/updater.json), `plugins.updater.pubkey`, and the job that signs the update fails unless the signature verifies against it. The private half lives beside the secrets of Apple, in the same folder of Infisical.

| Secret                               | Purpose                                          |
| ------------------------------------ | ------------------------------------------------ |
| `TAURI_SIGNING_PRIVATE_KEY`          | Ed25519 private key that signs `Spwn.app.tar.gz` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Its passphrase; unset means none                 |

```sh
pnpm --dir app/desktop exec tauri signer generate -w ~/.tauri/spwn-web.key
```

Paste the private key into `TAURI_SIGNING_PRIVATE_KEY` and its passphrase into `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Paste the public key into `plugins.updater.pubkey` and commit that change once. Never rotate it casually: see [Key rotation](#key-rotation).

### Open Infisical to the runs of this repository

The workflow reads nothing until two things are true:

1. **The secrets are in the folder the workflow reads.** Copy the eight keys of the folder `/spwn` of the infrastructure project into project `studio-ci`, environment `prod`, folder `/spwn`: `studio-ci` is the only project that the identity of CI may view.
2. **The runs present the subject that the identity trusts.** The identity `studio-ci` trusts `repo:jterrazz@18480834/*:ref:refs/{heads/main,tags/v*}` with audience `https://github.com/jterrazz`, the immutable form every other repository of the owner uses. This repository still presents the default `repo:jterrazz/spwn:ref:…`: turn on the immutable subject for it (GitHub, the customization of the OIDC subject claim of the repository, `use_immutable_subject`), after which it reads `repo:jterrazz@18480834/spwn@1169179413:ref:refs/…`.

The first real proof is then a dry run on `main`, `gh workflow run publish.yaml --ref main`: it reads the secrets, signs and notarizes every artifact, and publishes nothing.

## Cutting a release

Use a version tag such as `v1.2.3` or `v1.2.3-rc.1` on the approved commit. Tags with a prerelease suffix produce a GitHub prerelease. The workflow sets the bundle version from the tag without the leading `v`. The command line identifies its source commit and date.

Check the release asset list with `gh release view v1.2.3 --json assets`. Confirm that `latest.json` names the correct version and links to the archive under the same tag. If a release is faulty, publish a corrected version under a fresh tag.

## Key rotation

If the private signing key is compromised, replace it in Infisical and commit the matching public key in the verifier configuration. Notify consumers of the change so they can verify the new key independently.

See [Develop](develop.md) for the gates a change passes before release.
