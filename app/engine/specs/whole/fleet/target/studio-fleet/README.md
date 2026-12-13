# studio-fleet

The owner's fleet, as a shared source of [spwn](https://github.com/jterrazz/spwn)'s Library: every machine of his, the roles they extend, the packs they are composed from, and the plugins that are his own, his dotfiles among them. Spwn reads it as `@fleet`, from a clone on each Mac, at the commit its record holds.

## The tree

```text
.github/workflows/check.yaml   every file validated, and a secret scan, pinned by commit
machinefiles/                  one role or one machine per file, told apart by their tags
packs/                         flat lists of plugins, grouped by what they are for
plugins/                       what only this fleet installs, each configuration a plain file beside its manifest
```

Every file names the others by their Library name: `'@fleet/<name>'` for a file of this fleet, `'@spwn/<name>'` for one of Spwn's store.

## The machines

| Machine                  | Kind         | Extends             | What it adds                            |
| ------------------------ | ------------ | ------------------- | --------------------------------------- |
| `jterrazz-macbook-pro`   | This Mac     | `workstation`       | nothing: everything comes from its role |
| `jterrazz-mac-mini`      | This Mac     | `host`              | always on; remote login expected on     |
| `development-linux`      | VM, MacBook  | `linux-dev`         | its image and its size                  |
| `development-linux-mini` | VM, Mac mini | `development-linux` | the mini's memory                       |
| `development-macos`      | VM, Mac mini | `macos-build`       | the Xcode image and its size            |

| Role                   | Extends | For                                                                            |
| ---------------------- | ------- | ------------------------------------------------------------------------------ |
| `base`                 |         | the values every machine gets: identity, signing, clock, the order of managers |
| `host`                 | `base`  | any Mac of his: secure, minimal, a host of machines                            |
| `workstation`          | `host`  | the Mac he works on every day                                                  |
| `linux-dev`            | `base`  | the Linux VM that receives everything                                          |
| `macos-build`          | `base`  | the macOS VM that builds for Apple                                             |
| `agent`                | `base`  | a throwaway Linux VM for one agent job                                         |
| `bench`, `macos-bench` | `base`  | the spwn port's throwaway gate benches                                         |

A key a file does not hold comes from the files it extends, merged by name: lists unite, a map's nearest leaf wins, `prefer:` is replaced whole. `spwn machinefile explain` names the file each value came from.

## Managers

An item names itself once per package manager, and the machine's chain says which it prefers: `base` orders Homebrew, then apt, then mise; `host` puts Homebrew then mise on a Mac and never uses uv; one item's `via:` pins its manager. A word of `prefer:`, `deny:` or `via:` names a manager whole, as `--manager` and `--to` do: `brew` is Homebrew, its formulae and its casks alike, so `deny: [brew]` leaves Homebrew nothing to install; `cask` names the casks alone. Among the managers a machine has, the preferred one installs; a manager it lacks is installed by the same plan only when it is the system's own (Homebrew on a Mac, apt on Ubuntu) or a file names it.

## Dotfiles

His configurations are plain files beside their plugins. What spwn writes into a file of his own (`~/.zshrc`, `~/.zprofile`, `~/.gitconfig`, `~/.ssh/config`) is one line that loads a file spwn wrote under `~/.config/spwn/`, between a begin and an end marker in the common managed-block convention, so everything spwn manages there is visible, shown in the plan, and removed as one block. A block he takes out is never written back.

## Secrets

None lives here: a VM is granted a value of the host's vault by name (`vault:github-token`, `vault:claude-token`), a sign-in is his and guided by the plan (`accounts:`), and a machine's keys are made on it and never leave it. The infrastructure servers keep their own Ansible and its secrets in `studio-infrastructure`: they are no concern of this fleet.

## A reset

On a fresh Mac, five gestures:

1. Install spwn.
2. `spwn init`: names the Mac (`jterrazz-macbook-pro`).
3. Sign in to GitHub, so his git clones this private repository to `~/Developer/studio-fleet`.
4. `spwn sources add fleet https://github.com/jterrazz/studio-fleet.git --clone ~/Developer/studio-fleet`, then `spwn machinefile follow @fleet/jterrazz-macbook-pro --nightly 03:00`.
5. `spwn machinefile plan`, then `spwn machinefile apply --seen <digest>`: every admin command of the plan is named first, and asked once, by Touch ID, in spwn's sudo mode.

What the plan lists as his and never does for him: the App Store, Claude and Tailscale sign-ins, approving the DNS profile in System Settings, turning FileVault on when its check says off.

The VMs are made from their files: `spwn machines create development-linux --from @fleet/development-linux` on the MacBook, the two others on the mini.

## What stays by hand

His repositories' clones, his data, and OrbStack until the infrastructure moves to a VM.
