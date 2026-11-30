# acceptance

The built program on a real machine, story by story, before a release.

## Contract

- Owns: the stories that cross the whole program as a person meets it, and the gates that run them.
- Imports: the built binary and the application, and nothing of their code.
- Imported by: nothing; a release waits for it.

## Pending

Each case waits for a real run, and says exactly what that run attests.

### The permissions of this Mac are Spwn Next's

macOS charges a consent to the responsible process of a chain, never to the child that asks. Attested on 2026-11-30 in a throwaway macOS 26.6.2 guest (25G83): an app bundle whose main program starts a child, as Spwn Next starts its engine, was run from an ssh session; the child's two preflight reads, Accessibility and Screen Recording, were charged by `tccd` to `com.apple.sshd-keygen-wrapper`, the top of the chain, and answered with that process's grants. So a read run in a guest over `ssh` says the ssh session's consent, never an app's.

Owed, by hand, in a throwaway macOS guest with a logged-in session:

1. Spwn Next opened from the Finder or `open -a`, so that launchd starts it; `spwn-next permissions list` and one `permissions ask` of each of the three.
2. `log show --predicate 'process == "tccd"' --info` over that minute names `com.apple.spwn.next` as `responsible` for every read of its engine. If it names the engine instead, the Permissions page says the engine's grants, and its sentence changes.
3. Each `permissions ask` opens System Settings on the pane its row names: `Privacy & Security, Local Network`, `General, Login Items`, `Notifications`.
4. A permission given there by hand reads `granted` once the window tells it; until then every row reads `not-read`.
