# Release

Rehearse a build, publish a version people can install, then check that the download is the one you made.
Everything is built for arm64, by the [Publish workflow](../../.github/workflows/publish.yaml).

A tag is what publishes. Anything you start by hand is a rehearsal:

| You do this                            | Signed and notarized | You get                         |
| -------------------------------------- | -------------------- | ------------------------------- |
| Start it on a branch other than `main` | No, ad hoc           | Workflow artifacts              |
| Start it on `main` or on a `v*` tag    | Yes                  | Signed artifacts, to try        |
| Push a `v*` tag                        | Yes                  | A GitHub release, once verified |

Only the publish job can write to the repository's contents. The
[Check workflow](../../.github/workflows/check.yaml) never touches the signing keys.

## How do I prepare the commit?

1. Commit the new version of the command line in its
   [package](../../apps/cli/package.json).
2. Record the store that version ships, by the ID of that commit:

    ```sh
    pnpm --filter @spwn/store record <commit>
    ```

    It writes [the sums](../../store/specs/plugins/worded/shipped.json) that keep
    [a new word alone](../../store/machines/machinefiles/README.md#when-a-sentence-may-change)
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

## What do people read about it?

The release page comes from [the changelog](../../CHANGELOG.md), through [one script](../../.github/release/notes.sh).

1. **Write as you merge.** A change that people notice adds its line under `Unreleased`, in the same pull request.
   Say what they gain or must do, never how it was built.
2. **Name the version before you tag.** Turn `Unreleased` into `## 1.2.3 (2027-01-31)` and add one sentence that sums it up.
   Leave out a section that would be empty.
3. **Look at the page:**

    ```sh
    bash .github/release/notes.sh v1.2.3
    ```

    The script adds the install commands and the links. It refuses a version with no words, and a stable one that leaves
    lines under `Unreleased`. The workflow asks it before it builds the apps.

Keep it under thirty seconds of reading: at most five highlights, one line each. A picture shows the real app of that version,
without the name of anyone's machine.

## How do I rehearse a release?

A rehearsal never publishes, so do one before every tag.

1. **Check the [proofs](test.md)** of the commit, then start **Publish**. On `main` it also signs, notarizes and
   signs the update, so start that one only if the maintainer agreed:

    ```sh
    gh workflow run publish.yaml --ref main
    ```

2. **Look at the Linux job.** It checks that the memory's shape has a step from the last release, then builds the
   guest programs and the native door. The desktop job takes that door.
3. **Look at both apps and the exported command line**, in
   [the desktop step](../../.github/release/desktop.sh). [Archiving](../../.github/release/archive.sh) comes after the
   signing this run needs.
4. **Download the `release` artifact** and check it, in its extracted folder:

    ```sh
    shasum -a 256 -c checksums.txt
    ```

    On Linux, use `sha256sum -c checksums.txt`.

The list covers every download, the Linux binary included. It has no signature of its own, so take it from the
release itself. On a signed run, check the macOS signatures and the update signature apart.

A signing check that fails on `main` or a `v*` tag stops the run. Solve it before you try to publish.

### If a build tool is missing

The [setup script](../../.github/release/setup.sh) checks pinned downloads for Rust, Node, pnpm and both Bun
targets. A separate read-only job [builds the verifier](../../.github/release/verifier.sh) of update signatures from
a checked crate. The Mac job compares that program with its digest before using it.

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

The [installer archives](../../.github/release/pack.sh) hold `Contents/`. The update archive holds `Spwn.app/`. The
installer takes its own channel's archive from `releases/latest/download`, checks its SHA-256 before it unpacks, and
links the command under the channel's name. It never reads the update manifest.

A power cut in the middle can leave a lock behind.
[Recover an interrupted install](../../scripts/install/README.md#how-do-i-recover-an-interrupted-install) says when it is
safe to remove.

## Signing and notarization

macOS opens an app without a warning when a known developer signed it and Apple checked it. Both happen in the
workflow, with keys that are never in this repository.

The [signing action](../../.github/actions/signing-secrets/action.yaml) proves which job it is with GitHub's OIDC
identity, and reads each value it needs by name from the maintainer's secret store. Keep those values out of GitHub
secrets, the checkout and the logs. A failed read does not stop the action, and masking does not make the job's
environment safe to print.

### Which runs can sign?

Only `main` and `v*` tags. The store must trust this repository for those two, with the audience
`https://github.com/jterrazz`. Compare the exact subject with the live policy, including the immutable owner and
repository IDs when it asks for them: the checkout cannot show you that policy.

On those refs, a preflight looks for seven required inputs before any build starts. It names all the missing ones at
once and fails, so an unsigned release cannot go out. It does not prove that the values work.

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

- **The certificate lives for one job**, in a temporary keychain with a random, masked password. The job deletes it even
  after a failure. Check that it did.
- **The whole bundle is verified**, deep and strict. The checker refuses a link, unexpected code inside, or any count of
  Mach-O files other than four. Each program needs the right team, the hardened runtime and a secure timestamp. The engine
  and the command line keep their own entitlements.
- **Each app goes to Apple** through `notarytool`, then the answer is stapled to it and checked before packing. The
  exported command line is verified by itself, and is not sent to Apple by itself.

After you change the certificate, check both apps and the exported command line on a signed rehearsal.

## The Tauri updater key

The update archive has a signature of its own, Ed25519, made with `TAURI_SIGNING_PRIVATE_KEY`. If the key is encrypted,
supply `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` too. Preflight does not ask for it, so a missing one shows up later, when
signing fails. The matching public half belongs in `plugins.updater.pubkey` in the
[verifier configuration](../../.github/release/updater.json).

The [update script](../../.github/release/window-update.sh) signs the archive with its
bundle version and verifies that binding before writing the manifest.
Its [test](../../.github/release/window-update.test.sh) makes its own keys and checks that a changed,
foreign, older or missing signature is refused.
Check `latest.json` for the version, the `darwin-aarch64-window` entry and the URL
of the signed archive under the same tag. These are release artifacts. The window has no update action.

To change the key, change the private value and the public half together, then verify the archive on a signed rehearsal. A
mismatch stops the workflow. Tell the people who use Spwn, and publish the new public key somewhere they can check it
independently. If the old key was compromised, say which one to stop trusting.

## How do I publish the approved commit?

Put a tag such as `v1.2.3` or `v1.2.3-rc.1` on that commit and push it. The push publishes. The app's version drops the
leading `v`, and a hyphen in the tag marks a prerelease.

### Check what people will download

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
command. Untagged builds report [`dev`](../../packages/core/kernel/configuration/place.ts).
Check [`data.commit` and `data.day`](../../apps/cli/infrastructure/outbound/terminal/version.ts)
against the tagged commit's abbreviated ID and date. The date comes
from [the commit](../../Makefile), so a later rebuild can show the same day.

If a release is faulty, publish the correction under a new version. Never move a tag: people may already hold what it
pointed to.

## Next

- [Test](test.md) has the proofs to run before the next one.
- [What Spwn trusts](../concepts/trust.md#what-does-the-build-check) says what a signature gives the person who installs.
