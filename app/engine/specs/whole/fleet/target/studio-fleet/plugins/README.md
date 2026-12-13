# plugins

What only this fleet installs, and why not in Spwn's store: his pins, his dotfiles, the gate benches' plumbing. A configuration is a plain file in the folder beside its manifest, never a heredoc.

| Plugin                                                                                        | Why it is here                                                                            |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `mise-toolchain`                                                                              | his pinned languages, `config.toml` placed and installed by mise                          |
| `zsh-config`                                                                                  | his zsh, loaded from `~/.zshrc`, and his tools first on the login PATH from `~/.zprofile` |
| `starship-config`                                                                             | his prompt                                                                                |
| `git-config`                                                                                  | his git shortcuts, included from `~/.gitconfig`                                           |
| `ssh-config`                                                                                  | the `Host *` stanza, included from `~/.ssh/config`                                        |
| `ghostty-config`                                                                              | his Ghostty and its two themes                                                            |
| `claude-config`                                                                               | the rtk hook, merged into Claude Code's settings                                          |
| `claude-code`                                                                                 | the agent, at a version pinned by its sum                                                 |
| `rtk`                                                                                         | the token-lean shell proxy, pinned by its sum                                             |
| `herdr-core`                                                                                  | the terminal core, pinned by its sum                                                      |
| `tailscale`                                                                                   | the fleet's network, as a cask                                                            |
| `bun-pinned`, `bun-pinned-macos`                                                              | the one Bun the spwn port runs, pinned by its sum                                         |
| `pnpm-corepack`                                                                               | pnpm through the pinned Node's corepack                                                   |
| `dev-apt`, `playwright-deps`, `playwright-browsers`                                           | what a Linux bench's gates build and test with                                            |
| `guest-shell`, `gate-host-root`, `gate-host`, `bench-memory`, `zsh`, `zsh-env`, `proof-guest` | the gate benches' plumbing                                                                |

A script names what it leaves (`creates:`) or how to read that it holds (`check:`), so a drift is seen; a script that does neither is refused.
