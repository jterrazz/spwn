# Release

Use the [Publish workflow](../../.github/workflows/publish.yaml) to rehearse a build and publish an approved version of Spwn for arm64.

| Event                                    | Signing and notarization | Result                            |
| ---------------------------------------- | ------------------------ | --------------------------------- |
| Manual run on a branch other than `main` | Ad hoc signatures        | Workflow artifacts                |
| Manual run on `main` or a `v*` tag       | Required                 | Signed rehearsal artifacts        |
| Push of a `v*` tag                       | Required                 | GitHub release after verification |

## How do I rehearse a release?

1. Check the [proofs](test.md) for the approved commit. Start **Publish** manually.
   Use `main` to exercise signing, notarization and the update signature.
2. Check the Linux job. It verifies the release memory ledger and builds the guest
   programs and the native door. The desktop job takes the shipped door from that build.
3. Check both desktop builds and the exported CLI in [the desktop step](../../.github/release/desktop.sh).
   [Archiving](../../.github/release/archive.sh) packs each channel after the signing
   steps required for this run.
4. Download the `release` artifact. In its extracted directory, check the list with
   `sha256sum -c checksums.txt` on Linux or `shasum -a 256 -c checksums.txt` on macOS.

The checksum list covers the downloads, including the Linux binary. It has
no signature of its own. Obtain it from the trusted release. Verify the macOS
code signatures and the updater signature separately on a signed run.

A dry run never publishes. A failed signing check on a protected ref stops the run.
Resolve it before trying to publish.

If the verifier or desktop job cannot load `libLLVM.dylib`, check
[the Rust setup](../../.github/release/setup.sh) on macOS. Both jobs use it.
It links the library from `rust/lib` into `rust/lib/rustlib/aarch64-apple-darwin/lib`.

## What should the archive contain?

| Asset                                                      | Reader                                                |
| ---------------------------------------------------------- | ----------------------------------------------------- |
| `spwn_darwin_arm64.tar.gz`                                 | The [Spwn installer](../../scripts/install/README.md) |
| `spwn-next_darwin_arm64.tar.gz`                            | The same installer with `next`                        |
| `Spwn_darwin_arm64.zip`                                    | Someone downloading the Spwn app bundle               |
| `spwn-darwin-arm64`                                        | The command line exported from Spwn                   |
| `spwn-linux-arm64`                                         | The Linux guest program                               |
| `checksums.txt`                                            | The installer and the release verification job        |
| `Spwn.app.tar.gz`, `Spwn.app.tar.gz.sig` and `latest.json` | The update verifier on signed runs                    |

The [installer archives](../../.github/release/pack.sh) hold `Contents/`.
The update archive holds `Spwn.app/`. The installer uses the tarball for its own
channel from `releases/latest/download`. It never consumes the update manifest.

## Signing and notarization

The [signing action](../../.github/actions/signing-secrets/action.yaml) uses the job's
GitHub OIDC identity to read named values from Infisical.
Scope the machine identity to this repository's `main` and `v*` refs and the
project, environment and folder configured in the action.
Keep the values in that folder and out of logs and the checkout.

| Setting                                           | What the signing job needs                                                                                                    |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` | A single-line base64 export of the application signing certificate and private key in PKCS#12 format, and the export password |
| `APPLE_SIGNING_IDENTITY`                          | The signing name matching the imported certificate                                                                            |
| `APPLE_ID`, `APPLE_TEAM_ID`, `APPLE_PASSWORD`     | The notarization account, its team and the app-specific password                                                              |

The [macOS signing script](../../.github/release/sign-macos.sh) checks the required
inputs, imports the certificate for the build and verifies the nested executables.
The [desktop step](../../.github/release/desktop.sh) passes the signing name to the build
as `SPWN_SIGNING_IDENTITY`. It unsets `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`
and `APPLE_SIGNING_IDENTITY` before building either channel.
The [release test](../../.github/release/verify.test.sh) runs on Linux with a stand-in
for Bun to check which inputs reach the build.

The workflow schedules cleanup even on failure. Each signed app goes through
notarization and stapling before its final archive is made.
After a certificate change, check both apps and the exported CLI on a signed rehearsal.

## The Tauri updater key

The update archive has its own signature. Keep the private half and its passphrase
in `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
The matching public half belongs in `plugins.updater.pubkey` in the
[verifier configuration](../../.github/release/updater.json).

The [update script](../../.github/release/window-update.sh) signs the archive with its
bundle version and verifies that binding before writing the manifest.
Check `latest.json` for the version, the `darwin-aarch64-window` entry and the URL
of the signed archive. These are release artifacts. The window has no update action.

When rotating the pair, coordinate the verifier change with the private values in
Infisical. Run a signed rehearsal and verify the archive with the new public half.
A mismatch stops the workflow. When replacing the key, notify users and
publish the new public key through a channel where they can verify it
independently. If the previous key was compromised, tell them which key
to stop trusting.

## How do I publish the approved commit?

Use a version tag such as `v1.2.3` or `v1.2.3-rc.1` on that commit.
The tag push starts publication. The app version drops the leading `v`.
A hyphen in the tag marks a prerelease.

The final job checks the sums again and creates the release against the existing tag.
Inspect the published assets with `gh release view v1.2.3 --json assets`, substituting
your version. For a stable release, check both channels from
[the latest release](https://github.com/jterrazz/spwn/releases/latest) in clean macOS VMs.
Follow [Install](../../README.md#install). Check each command's
[`--version --json`](../../app/cli/infrastructure/outbound/terminal/version.ts)
for the expected version, abbreviated commit and commit date. The date comes
from [the commit](../../Makefile), so a later rebuild can show the same day.

If a published release is faulty, publish the correction under a fresh version
tag. Keep the original tag attached to the commit it identified.

For an interrupted local install, follow [the installer's recovery steps](../../scripts/install/README.md#how-do-i-recover-an-interrupted-install).
