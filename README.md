<h1 align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/logo-dark.webp"><img src="docs/_assets/logo-light.webp" width="187" alt="Spwn for Mac"></picture>
</h1>

<p align="center"><strong>Turn your Mac into a fleet of fully equipped computers for AI agents.</strong></p>

<p align="center">
  <a href="https://github.com/jterrazz/spwn/releases/latest/download/Spwn_darwin_arm64.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/download-dark.webp"><img src="docs/_assets/download-light.webp" width="188" alt="Download for Mac"></picture></a>
</p>

<p align="center">
  <a href="store/machines/machinefiles/README.md">Library</a> ·
  <a href="#use-the-cli">CLI</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="https://spwn.sh">Website</a>
</p>

<p align="center">
  <a href="https://spwn.sh"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/fleet-dark.webp"><img src="docs/_assets/fleet-light.webp" width="824" alt="Here’s your computer. You’re all set. Spwn shows six virtual machines on a Mac mini, which ones are running and how much of the Mac each one uses."></picture></a>
</p>

One agent tests a pull request. Another turns sales data into a chart. A third cuts a launch video.
**Each gets its own computer, set up for the job.** You can see them all in one Mac window.

## Why it exists

Think of a new teammate's first day. They open their laptop and the editor, browser
and build tools are already there.

With Spwn, you can give an agent the same start. Pick a setup from the Library, review
the plan and apply it to a fresh virtual machine. The next agent can start from the same
setup with its own disk and files.

## What you get

<p align="center">
  <a href="store/machines/machinefiles/README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/setup-dark.webp"><img src="docs/_assets/setup-light.webp" width="410" alt="Pick a setup. The Developer machine comes with Docker, GitHub CLI, Chromium, Node.js, Bun, uv and Claude Code."></picture></a>
  <a href="docs/guides/approve-a-change.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/plan-dark.webp"><img src="docs/_assets/plan-light.webp" width="410" alt="Review the plan. Spwn asks to install Docker, GitHub CLI and the Developer sample on dev."></picture></a>
  <a href="#use-the-cli"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/agent-dark.webp"><img src="docs/_assets/agent-light.webp" width="410" alt="Put your agent to work. Use the Spwn CLI to read the test result from the Developer sample in dev."></picture></a>
  <a href="https://spwn.sh/docs/activity"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/_assets/capacity-dark.webp"><img src="docs/_assets/capacity-light.webp" width="410" alt="Manage your fleet. Capacity shows how five machines share 44 GB of the 64 GB on this Mac."></picture></a>
</p>

| Job                                                                   | What your agent can do                                                         |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Developer](store/machines/machinefiles/developer.yaml)               | Test a pull request in Chromium with the project's services running in Docker. |
| [Data analyst](store/machines/machinefiles/data-analyst.yaml)         | Query a sales export with DuckDB and share the analysis in a Jupyter notebook. |
| [Video editor](store/machines/machinefiles/video-editor.yaml)         | Turn clips into a captioned demo with FFmpeg and HyperFrames.                  |
| [Bookkeeper](store/machines/machinefiles/bookkeeper.yaml)             | Read scanned receipts with Tesseract and flag missing matches in a statement.  |
| [Reverse engineer](store/machines/machinefiles/reverse-engineer.yaml) | Compare two builds of your own app and see which public functions changed.     |

Each [Library setup](store/machines/machinefiles/README.md) starts with Ubuntu and includes a sample
you can run without an account. Sign in to the services you need for your own work.

The Library above follows `main`. See [what ships in your version](CHANGELOG.md).

## How it works

A **Machinefile** describes a computer. This excerpt from the
[Developer setup](store/machines/machinefiles/developer.yaml) asks for GitHub CLI and Docker
and checks that the Docker service responds.

```yaml
image: '@spwn/ubuntu-24.04'
size:
    cpus: 4
    memory: 8G
    disk: 64G
plugins:
    - '@spwn/gh'
    - '@spwn/docker'
checks:
    docker-daemon: answers
```

If GitHub CLI is already installed, Spwn leaves it alone. You see the missing steps
before anything runs. **Your approval applies to the exact plan you reviewed.**
If the plan changes, Spwn stops and asks you to review it again.

Spwn manages Linux and macOS virtual machines on the Mac running the app. A Machinefile
can also target the Mac itself. [Check the target](docs/guides/approve-a-change.md) before you apply a plan.
To rebuild a machine, create another from the same file. [See the current limits](docs/concepts/limits.md).

## Install

You need **Apple silicon and macOS 26 or later**. Already have Spwn?
[Update your copy](docs/guides/update.md) to keep your machines.

1. [Download Spwn for Mac](https://github.com/jterrazz/spwn/releases/latest/download/Spwn_darwin_arm64.zip).
   Unzip it, drag **Spwn.app** to Applications and open it.
2. Open **Library** and select **Developer**. Choose **Spawn this computer** and name it `dev`.
3. Review the resources, start the machine and [apply the setup](https://spwn.sh/docs/machinefiles).
   Open a terminal in `dev` and [try the sample](store/machines/machinefiles/README.md#try-the-sample).
   It fixes a failing test and saves the result in `~/work/sample/review.txt`.

### Use the CLI

The Mac app includes the CLI. [Add it to your path](https://spwn.sh/docs/cli#install)
and leave the app running in the menu bar. Then give your agent a task.

> In `dev`, read the Developer sample's test result and tell me what the Machinefile
> would change. Stop before installing anything.

```sh
spwn machines list
spwn machines exec dev -- \
  sh -c 'cd ~/work/sample &&
    cat review.txt'
spwn machinefile plan \
  --on dev --json
```

Only the command after `--` runs inside `dev`. The plan reads the machine's state.
[Give an agent a machine](https://spwn.sh/docs/cli#for-agents) or
[inspect one yourself](docs/start/inspect-a-machine.md).

<details>
<summary>Install from Terminal or try Spwn Next</summary>

For a fresh install, [read the script](scripts/install/install.sh) and run it as yourself
without `sudo`. It checks the archive's checksum and stops if either destination is taken.

```sh
curl -fsSL \
  https://spwn.sh/install.sh |
  sh
```

The [installer](scripts/install/README.md) puts the app in `~/Applications/Spwn.app` and links `~/.local/bin/spwn`.
For a second installation with separate data, run `sh scripts/install/install.sh next`
from a checkout of this repository. It installs `~/Applications/Spwn Next.app` and
`~/.local/bin/spwn-next`.

Add `~/.local/bin` to your `PATH` if needed.
Open the app once from `~/Applications`. After that, `spwn open --background` starts
Spwn in the menu bar. Run `spwn --version` to check your build against the
[latest release](https://github.com/jterrazz/spwn/releases/latest).
Use `spwn --help` for the commands in your build.

</details>

## Before you trust it with real work

- **An agent on your Mac keeps its Mac permissions.** A machine name directs a command.
  Any program running as you can still access what Spwn keeps under your account.
  [Read the trust model](docs/concepts/trust.md) before saving credentials.
- **Leave automatic deletion off** if other tools create machines on this Mac.
  Spwn could mistake a new disk for an old one.
  [Check both rules](docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).

## Find your way

| If you want to                       | Start with                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| Create a machine from Terminal       | [Your first machine](docs/start/first-machine.md)                                   |
| Understand images, packs and plugins | [The words of Spwn](docs/concepts/words.md)                                         |
| Look up a command                    | [Command reference](docs/reference/commands.md)                                     |
| See what changed                     | [Changelog](CHANGELOG.md)                                                           |
| Change Spwn                          | [Architecture](docs/concepts/architecture.md) and [Develop](docs/guides/develop.md) |
| Explore the manual                   | [Documentation map](docs/README.md)                                                 |

## License

[MIT](LICENSE). See the [third-party licenses](docs/concepts/licenses.md) and
[credits for the tool icons](docs/_assets/tool-marks-license.txt).
