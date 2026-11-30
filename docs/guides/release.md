# Release

How a release is signed and started: the keys the owner sets up once, the tag that starts the pipeline, and how to undo one.

Spwn is not deployed: it is released. The artifacts live in a GitHub Release, and nothing runs or stays alive after it. The pipeline is `.github/workflows/publish.yaml`, and it still builds the first programs of the repository: the pipeline of the new tree, and the update of the application, are the first release's lot, so what follows is what survives it, the signing and the tag, and no description of the build.

## What the workflow reads

The workflow stores no secret in GitHub. Each job that signs reads the secrets it names from Infisical, through the OIDC token of the job, with `.github/actions/signing-secrets`: the machine identity `studio-ci`, project `studio-ci`, environment `prod`, folder `/spwn`. The project and the folder are the workflow's `SIGNING_SECRETS_PROJECT` and `SIGNING_SECRETS_PATH`. Every value is masked in the log, and a secret a job does not name is never in its environment.

Infisical gives a token to `main` and to a `v*` tag alone. On those two refs the first job, Signing, fails when a secret is missing, naming the missing ones, and nothing is built or released: a tag never ships unsigned. A dry run on any other branch reads nothing and builds unsigned. The Check workflow never signs.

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

No artifact carries entitlements: nothing the application starts uses an API that the hardened runtime withholds without one. A signature is checked after it is made: every Mach-O of a bundle, nested bundles included, carries the hardened runtime and the team of the outer bundle, and a secure timestamp unless it is signed ad hoc. The signing script signs ad hoc with `APPLE_SIGNING_IDENTITY=-` and skips notarization with `MACOS_NOTARIZE=skip`, to run its logic on a Mac with no certificate.

### The updater key

The key signs the update of the application, `Spwn.app.tar.gz`. The public half is copied into the configuration of the updater, `plugins.updater.pubkey`, and the job that signs the update fails unless the signature verifies against it. The private half lives beside the secrets of Apple, in the same folder of Infisical.

| Secret                               | Purpose                                          |
| ------------------------------------ | ------------------------------------------------ |
| `TAURI_SIGNING_PRIVATE_KEY`          | Ed25519 private key that signs `Spwn.app.tar.gz` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Its passphrase; unset means none                 |

```sh
npx tauri signer generate -w ~/.tauri/spwn-web.key
```

Paste the private key into `TAURI_SIGNING_PRIVATE_KEY` and its passphrase into `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Paste the public key into `plugins.updater.pubkey` and commit that change once. Never rotate it casually: see [Key rotation](#key-rotation).

### Open Infisical to the runs of this repository

The workflow reads nothing until two things are true:

1. **The secrets are in the folder the workflow reads.** Copy the eight keys of the folder `/spwn` of the infrastructure project into project `studio-ci`, environment `prod`, folder `/spwn`: `studio-ci` is the only project that the identity of CI may view.
2. **The runs present the subject that the identity trusts.** The identity `studio-ci` trusts `repo:jterrazz@18480834/*:ref:refs/{heads/main,tags/v*}` with audience `https://github.com/jterrazz`, the immutable form every other repository of the owner uses. This repository still presents the default `repo:jterrazz/spwn:ref:…`: turn on the immutable subject for it (GitHub, the customization of the OIDC subject claim of the repository, `use_immutable_subject`), after which it reads `repo:jterrazz@18480834/spwn@1169179413:ref:refs/…`.

The first real proof is then a dry run on `main`, `gh workflow run publish.yaml --ref main`: it reads the secrets, signs and notarizes every artifact, and publishes nothing.

## Cutting a release

Follow semver: `vMAJOR.MINOR.PATCH`. A patch fixes bugs with no change of API, a minor adds what is backward compatible, a major breaks. A prerelease takes the suffix `-beta.N` or `-rc.N`, and the tag alone marks it. A program carries its version from the tag, injected when it is linked, so no source file is bumped.

```sh
git tag -a v1.2.3 -m "Release v1.2.3"
git push origin main
git push origin v1.2.3
```

The push of the tag starts the workflow. A manual run of it, `workflow_dispatch`, is a dry run: every job builds, signed and notarized on `main`, unsigned elsewhere, and nothing is published. Watch it with `gh run watch`, then check the release:

```sh
gh release view v1.2.3 --json assets -q '.assets[].name'
curl -sL https://github.com/jterrazz/spwn/releases/latest/download/latest.json | jq '.version, (.platforms | keys)'
```

The checksums file must be among the assets, and the version of the update manifest must be the tag without its `v`.

## Troubleshooting

- **"signature mismatch" in the logs of the updater.** The application was built with another private key than the one that signs, so check `TAURI_SIGNING_PRIVATE_KEY` in Infisical, or the public key in the configuration of the updater does not match the pair, so regenerate and sync. A release job cannot ship such a pair: signing the update fails first.
- **A tag was pushed and the workflow did not start.** The workflow fires on `v*`, so `1.2.3` without the `v` does not. Delete the tag, locally and on the remote with `git push origin :refs/tags/v1.2.3`, and tag again.

## Key rotation

If the private key of the updater leaks, generate a new pair, update `TAURI_SIGNING_PRIVATE_KEY` in Infisical and `plugins.updater.pubkey`, and cut a new release. An installed application cannot update to it, since the signature does not verify with the old public key: a rotated key strands every installed application on its version, which must be downloaded again. Publish a notice on the website.

## Reverting a release

Delete the tag and the release, then push corrected artifacts:

```sh
git tag -d v1.2.3
git push origin :refs/tags/v1.2.3
gh release delete v1.2.3 --yes
```

An install that already checked for an update keeps what it saw for up to a day.

See [Develop](develop.md) for the loop and the gates a change passes before it is ever in a tag.
