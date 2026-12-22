# Release

Use the [Publish workflow](../../.github/workflows/publish.yaml) to rehearse a build and publish an approved version of Spwn for arm64.

| Event                                    | Signing and notarization | Result                            |
| ---------------------------------------- | ------------------------ | --------------------------------- |
| Manual run on a branch other than `main` | Ad hoc signatures        | Workflow artifacts                |
| Manual run on `main` or a `v*` tag       | Required                 | Signed rehearsal artifacts        |
| Push of a `v*` tag                       | Required                 | GitHub release after verification |

Manual runs have read-only access to repository contents. They can still
sign on the two permitted kinds of ref. Only the publish job has write
access to contents. The [Check workflow](../../.github/workflows/check.yaml)
does not use release signing.

## How do I prepare the commit?

1. Commit the new version of the command line in its
   [package](../../app/cli/package.json).
2. Record the store that version ships, by the ID of that commit:

    ```sh
    pnpm --filter @spwn/store record <commit>
    ```

    It writes [the sums](../../store/specs/plugins/worded/shipped.json) that keep
    [a new word alone](../../store/machinefiles/README.md#when-a-sentence-may-change)
    from installing a plugin again.

3. Commit the sums. Check that commit before you approve and tag it:

    ```sh
    pnpm --filter @spwn/store recorded <commit to tag>
    ```

    It fails when that commit holds another store or another version than the one
    recorded, and names each file. The [workflow](../../.github/workflows/publish.yaml)
    runs it on every `v*` tag before it builds, so such a tag publishes nothing.

The [store's proof](../../store/specs/plugins/worded/worded.test.ts) stays red from
the first step to the third, and names the command to run.

It also names each file the last release shipped that the store no longer has.
Say in its list, `gone`, what becomes of a machine that installed from that file.
Empty the list when you record a release.

## How do I rehearse a release?

1. Check the [proofs](test.md) for the approved commit. Start **Publish** manually.
   Use `main` to exercise signing, notarization and the update signature.
   From the CLI, run `gh workflow run publish.yaml --ref main` only when
   authorized to start a signed rehearsal.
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

The [setup script](../../.github/release/setup.sh) checks pinned downloads
for Rust, Node, pnpm and both Bun targets. Before signing preflight,
a separate read-only job [builds the verifier](../../.github/release/verifier.sh)
from a checked crate with locked dependencies. The Mac job checks
that binary against the digest from the verifier job before using it.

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
It checks SHA-256 before extraction and links the command under the channel's
name. Forced termination or power loss can leave a lock behind.
[Check the process and lock](../../scripts/install/README.md#how-do-i-recover-an-interrupted-install)
before retrying. Wait if in doubt. Only remove an empty directory you own
after confirming the installer has stopped.

## Signing and notarization

The [signing action](../../.github/actions/signing-secrets/action.yaml) uses the job's
GitHub OIDC identity to read named values from Infisical.
The owner provisions the signing inputs in project `studio-ci`,
environment `prod`, folder `/spwn`. Keep them out of GitHub secrets,
the checkout and logs. The action requests each named value separately
and lets a failed read continue. Treat the job environment as sensitive,
even with masking.

### Which runs can sign?

Check that the machine identity trusts this repository's subject for
`main` and `v*` tags with audience `https://github.com/jterrazz`.
Verify the actual subject format against the trust policy, including
immutable owner and repository IDs when required. The checkout alone
cannot show that the live policies match.

The workflow skips these reads on other branches. On a signing ref,
preflight checks seven required inputs before the product jobs can run.
It reports missing names together and fails instead of publishing an
unsigned release. Passing preflight does not prove that the values work.
Each signing step still needs the relevant inputs.

### What does the Mac job check?

| Setting                                           | What the signing job needs                                                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` | A single-line base64 export of the Developer ID Application certificate and private key in PKCS#12 format, and the export password |
| `APPLE_SIGNING_IDENTITY`                          | The full signing name or its SHA-1 fingerprint, matching the imported certificate                                                  |
| `APPLE_ID`, `APPLE_TEAM_ID`, `APPLE_PASSWORD`     | A team member’s Apple ID, the matching ten-character team ID and an app-specific password. Never use the account password          |

The [macOS signing script](../../.github/release/sign-macos.sh) checks the required
inputs, imports the certificate for the build and verifies the nested executables.
The [desktop step](../../.github/release/desktop.sh) passes the signing name to the build
as `SPWN_SIGNING_IDENTITY`. It unsets `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`
and `APPLE_SIGNING_IDENTITY` before building either channel.
The [release test](../../.github/release/verify.test.sh) runs on Linux with a stand-in
for Bun to check which inputs reach the build.

The job imports the certificate into a temporary keychain with a random,
masked password. It schedules deletion of that keychain and its files
even on failure. Confirm cleanup succeeded.

The signed bundles must pass deep, strict verification. The checker
refuses links, unexpected nested code and any executable count other
than four Mach-O files. Each expected executable must have the right
team, hardened runtime and secure timestamp. The engine and CLI keep
their own entitlements. The exported CLI is verified independently.

The job submits each signed app through `notarytool`, then staples and
validates it before packaging. The workflow does not submit the
standalone CLI separately for notarization.
After a certificate change, check both apps and the exported CLI on a signed rehearsal.

## The Tauri updater key

The update archive has its own Ed25519 signature. The owner provisions
`TAURI_SIGNING_PRIVATE_KEY` in the same folder as the Apple inputs.
Supply `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` for an encrypted key. The
passphrase is optional in preflight. If the key requires one, the
noninteractive signing step can still fail without it.
The matching public half belongs in `plugins.updater.pubkey` in the
[verifier configuration](../../.github/release/updater.json).

The [update script](../../.github/release/window-update.sh) signs the archive with its
bundle version and verifies that binding before writing the manifest.
Check `latest.json` for the version, the `darwin-aarch64-window` entry and the URL
of the signed archive under the same tag. These are release artifacts. The window has no update action.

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
Follow [Install](../../README.md#install). In each app's `Contents/Info.plist`,
compare [`CFBundleShortVersionString`](../../.github/release/window-update.sh)
with the tag without its leading `v`.

For both `spwn --version --json` and `spwn-next --version --json`, check
that `data.version` matches the bundle version on a tagged release.
The [desktop build](../../.github/release/desktop.sh) checks each bundled
command. Untagged builds report [`dev`](../../core/kernel/configuration/place.ts).
Check [`data.commit` and `data.day`](../../app/cli/infrastructure/outbound/terminal/version.ts)
against the tagged commit's abbreviated ID and date. The date comes
from [the commit](../../Makefile), so a later rebuild can show the same day.

If a published release is faulty, publish the correction under a fresh version
tag. Keep the original tag attached to the commit it identified.
