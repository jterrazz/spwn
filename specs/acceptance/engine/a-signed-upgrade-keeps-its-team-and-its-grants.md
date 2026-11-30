# A signed upgrade swaps only an app of the same team, and keeps the grants of the app it replaces

- Where: a throwaway macOS guest with a logged-in session, or the test account of the new engine (the REAL lot), never an account of the owner; two releases of Spwn Next signed with Developer ID by one team and notarized, the older installed by `scripts/install/install.sh`, and a third build of the newer version signed by another team, or ad hoc.
- Given: Spwn Next open on the older release, its Local Network grant given in `Privacy & Security, Local Network`; `codesign --display --verbose=2` of the app installed, its `TeamIdentifier=` line written down.
- Do: `spwn-next upgrade --yes` against a page of releases that names the newer release; then, from a fresh install of the older one, against a page whose archive is the build of the other team, its sum right.
- Expect:
    1. `/usr/bin/codesign --verify --strict` of the release's app, unpacked beside the one installed, exits 0 with nothing said, and `--display --verbose=2` writes one `TeamIdentifier=` line, the team written down. HYPOTHESIS 2026-11-30: codesign answers an app bundle at its folder's path, and writes the display on its stream of errors; read both on the real release.
    2. The upgrade answers `installed`, Spwn Next comes back as the newer version under the same pid of its process, `.Spwn Next.app.next` is gone once its engine answered, the older release lies beside it as `.Spwn Next.app.prev`, the released `Spwn.app` is byte for byte as it was, and its log says `answered its first hello, and the version before is kept as the way back`.
    3. Local Network is still listed and switched on for Spwn Next after the swap, with nothing asked. HYPOTHESIS 2026-11-29 (`T/machines/TODO.md:89`): a Developer-ID update keeps it; this run settles it.
    4. The build of the other team is refused as `engine.unsigned`, naming both teams; the app installed is the older one byte for byte, nothing lies beside it, and Spwn Next still runs.
- Attestation: each command, its exit status and its output, and a capture of the Local Network pane before and after, written beside this case.
