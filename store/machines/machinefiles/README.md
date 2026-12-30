# machinefiles

A computer for a job, with its starting image, tools, skills and checks.

## Pick a computer

Start with a clean Ubuntu 24.04 guest on Apple silicon. The file suggests
the processor count, memory and disk. Choose a disk at least as large as the
image. Each job includes Git, Claude Code, RTK and skills for the work.

Every job here is for a Linux machine. On a macOS machine its plan is refused
before anything is installed, and the refusal says to make a Linux machine.
A job that needs a browser gets Chromium without a display, and no other browser.

| Job                                       | What it is for                                                     | What its sample shows                                                                        | What needs a person                                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [Developer](developer.yaml)               | Write code, run its tests and review changes before they ship.     | A failing test is fixed and its one-line change is checked.                                  | Sign in to GitHub, set your Git identity and give your user access to Docker.                                                               |
| [Reverse engineer](reverse-engineer.yaml) | Compare builds with REA and explain how a feature changed.         | Two builds reveal a missing public function.                                                 | Choose copies of your own builds or get permission to inspect them.                                                                         |
| [Data analyst](data-analyst.yaml)         | Explore your data, answer questions and draw charts you can share. | A small sales file becomes a table, a Matplotlib chart and a notebook.                       | Check that access to your warehouse is read-only.                                                                                           |
| [Bookkeeper](bookkeeper.yaml)             | Match receipts to bank statements and list what does not add up.   | Two lists are compared. A PDF is also written and read back, without feeding the comparison. | Check host encryption and read-only access. Keep payments and filings with a person.                                                        |
| [Video editor](video-editor.yaml)         | Turn pictures and clips into short videos with captions.           | Two drawings and a cut clip become a four-second video with captions.                        | Check media rights and the [Remotion license](https://www.remotion.dev/docs/license). Your team may need a company license to use Remotion. |

Start with `job-sample` inside the machine. It uses made-up data and needs no
account. An agent on your Mac can use the Spwn CLI to work on the same machine.
To use Claude Code inside the machine, sign in there with `claude auth login`.

## Start a job

On a Mac with the Ubuntu image available, choose a new machine name.
This example uses `edit`. [Review the plan](../../../docs/guides/approve-a-change.md)
and the installer sources before allowing the work.

```sh
spwn library list --source spwn --kind machinefile
spwn library show @spwn/video-editor
spwn machines create edit --from @spwn/video-editor
spwn machines start edit
spwn machinefile validate @spwn/video-editor --on edit
spwn machinefile plan --on edit
spwn machinefile plan --on edit --json
```

Inspect the JSON steps and
their `run` arguments for the actual scripts, URLs and expected checksums.
The digest binds approval to the plan. It cannot authenticate a download.
The installer checks the bytes of each pinned archive before using it.

### What can change between installations?

Ubuntu chooses package versions from signed repositories at plan time.
APT checks the package hashes against authenticated metadata. Dependencies
can change during installation. Skills come from specific Git commits.
All jobs check the Claude Code 2.1.352 and RTK 1.4.0 downloads against
SHA-256 values from the publisher manifest and GitHub release respectively.
The job plugins install these versions directly and leave the general-purpose
store installers alone.

| Job              | Additional verified downloads                                                                                                                | Still selected during setup                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Developer        | Agent Browser 0.45.1, Chromium 1208, Node 24.22.2, Bun 1.5.0 and uv 0.14.0                                                                   | Ubuntu packages including the compiler, Docker and GitHub CLI                                                                                              |
| Reverse engineer | REA 7.2.0, Ghidra 12.2, Kuna 1.1000, Temurin JDK 25.0.5.1+2, WABT 1.0.42, Apktool 3.0.3, jadx-headless-mcp 0.8.0, Node 24.22.2 and uv 0.14.0 | Ubuntu packages including LLVM, abidiff, SQLite, TShark, sigrok-cli and YARA                                                                               |
| Data analyst     | uv 0.14.0, DuckDB 2.0.1, JupyterLab 4.7.0 and Matplotlib 3.11.2                                                                              | Ubuntu packages including PostgreSQL client and Python libraries, Python 3.12 patch release and the dependencies of JupyterLab and Matplotlib chosen by uv |
| Bookkeeper       | Agent Browser 0.45.1, Chromium 1208 and uv 0.14.0                                                                                            | Ubuntu packages including Calc, Poppler, Tesseract and Python libraries                                                                                    |
| Video editor     | Node 24.22.2, Chromium 1208 and HyperFrames 0.10.41                                                                                          | Ubuntu packages including fonts and FFmpeg, plus npm dependencies of HyperFrames                                                                           |

Node uses the release SHA-256 list. The other pinned tools use GitHub
release hashes, the PyPI wheel hashes or npm's SHA-512 integrity value.
Trust in the publishing accounts, package indexes and dependency resolvers
remains necessary. The Chromium hash comes from measuring the Playwright
Linux arm64 archive. It detects later changes but supplies no independent
publisher signature.

If you approve the full plan, replace `DIGEST` with its digest. Review any new
plan from the beginning. An empty plan means no more installation steps are
pending. A sign-in or tool check can still need attention.

```sh
spwn machinefile apply --on edit --seen DIGEST --yes
spwn machinefile plan --on edit
spwn checks run --on edit
```

### Which step gives the browser its sandbox?

Chromium keeps each page in a sandbox. Ubuntu 24.04 forbids that to programs it
does not know. The jobs with a browser therefore show one administrator step,
[browser-sandbox](../plugins/browser-sandbox/scripts/install.sh). It puts the
browser in `/opt/spwn`, a folder of the administrator that your account can
read and cannot change. Where Ubuntu sets that limit, it also writes
`/etc/apparmor.d/spwn-browser-shell`, which allows the sandbox to that one file
by its exact path. The limit stays on for every other program. A system without
the limit gets the browser and no profile.

The profile gives the browser no more than Ubuntu gives the browsers it knows. A
program on the machine can still start this one and ask it to run a page.

### Who updates the browser?

The store does, since your account cannot. The version is written in the plugin
with the sum of its download. A newer one comes with a newer Spwn, as an
administrator step in the plan of your next apply. It replaces the profile
first, then removes the older browser. The night's updates never do it.

It stays while another plugin of the job needs it. When `browser-ready` says the
browser is broken, its repair names every plugin to remove with it.

Removing `@spwn/browser-sandbox` shows one more administrator step,
[its removal script](../plugins/browser-sandbox/scripts/remove.sh). It unloads the
profile, then deletes the profile and the browser. If the unload fails, it
stops and leaves both.

The check `browser-ready` opens a page with Agent Browser, as you do. It says the
browser is broken when the sandbox cannot start.

### Where do the tools go, and what if an install stops?

Each installer owns one folder under `~/.local/share`, named after its
versions and a sum of its recipe, such as `job-node-24.22.2-…`. The commands
in `~/.local/bin` lead there. A cache cleanup leaves both in place.

- **It stopped halfway.** Apply again. The unfinished download is removed and
  the install starts over.
- **A new version arrives.** It lands beside the old folder, then the commands
  move to it. The old folder stays with anything you added. Delete it when
  you no longer need it. Packages you installed with `npm install -g` stay in it too.
- **It refuses a path.** Something of yours is where a tool should go. Move
  the file, link or folder the message names, then apply again.
- **A tool is damaged.** Its check says so and shows the repair: move its
  folder aside, remove the plugin, apply again. Your files stay in the folder
  you moved. Spwn moves a folder with a missing command to `….aside-1` by itself.

### Which licences do the skills have?

The [REA skill](https://github.com/morluto/rea/tree/b945c9c83362fc49e12082378d09f77b2a386544/.agents/skills/reverse-engineer-anything)
comes from the commit tagged `rea-agents-7.2.0` under the
[MIT license](https://github.com/morluto/rea/blob/b945c9c83362fc49e12082378d09f77b2a386544/LICENSE).
The job uses `rea` from that release in place of a package runner.

The `pdf` and `xlsx` skills of the analyst and the bookkeeper come from
[anthropics/skills](https://github.com/anthropics/skills). At the commit Spwn
pins, both are under the [Apache License 2.0](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/pdf/LICENSE.txt).
It lets anyone use, copy and share them if the licence travels along. Spwn ships
no copy. The machine fetches them from the publisher with their `LICENSE.txt`.
Before [6 November 2026](https://github.com/anthropics/skills/commit/2c5958ecac)
they had narrower terms, so a pin to an older commit needs its own reading.

## Try the sample

The first page of each job is `~/work/start.md` in the machine, such as
[this one for comparing builds](../plugins/reverse-engineer-sample/start.md). Run these commands **in the machine**. The sample uses made-up data,
needs no account and makes no model call.

```sh
export PATH="$HOME/.local/bin:$PATH"
job-sample
```

The script and its inputs stay with the job in `~/.local/share/job-sample`.
Everything it makes goes to `~/work/sample`. Delete that folder whenever you
like. Applying the job again leaves it deleted. `job-sample` makes it again.

| Script                                                        | Open in `~/work/sample`                                                     |
| ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [Developer](../plugins/developer-sample/run.sh)               | `basket/`, `change.diff` and the scripted checks in `review.txt`            |
| [Reverse engineer](../plugins/reverse-engineer-sample/run.sh) | `report.md` and `changes.json`, both C files, their builds and public names |
| [Analyst](../plugins/notebook-sample/notebook.sh)             | `table.csv`, `sales.ipynb` and `chart.png`                                  |
| [Bookkeeper](../plugins/bookkeeper-sample/run.sh)             | `reconciliation.txt` in cents. `receipts.pdf` and `scanned.txt` stand alone |
| [Video](../plugins/video-sample/render.sh)                    | `preview.mp4`, four seconds at 24 frames per second, and `doctor.json`      |

[Reverse Engineer Anything](https://github.com/morluto/rea/releases/tag/rea-agents-7.2.0)
ships here as the official `rea-agents` package. Spwn checks its pinned SHA-512
before extracting the bundled runtime and dependencies. No global npm install,
model call or account registration runs during this step. The workspace
instructions in `~/work` guide Claude Code and other coding agents through an
offline comparison. Start with copies of files you may inspect.

Use `rea-source` to print the path to the
[matching source snapshot](https://github.com/morluto/rea/tree/b945c9c83362fc49e12082378d09f77b2a386544).
It includes the original manual in `docs/README.md`. The archive contains the
files from the release commit without Git history or third-party submodules.
The executable uses the packaged runtime. There is no source build of REA.

The first install checks the pinned archives and builds the Ghidra decompiler
for Linux ARM64 using the C++ source in the Ghidra release. The reader and
the JDK stay together in their own versioned folder. Allow extra time for
this first build. Keep live capture permissions off if Ubuntu asks. The job
uses only saved files.

Run `rea-check` in the machine or look at its checks in Spwn.

- `rea-ready` checks release 7.2.0 and the local source and manual.
- `rea-skill-ready` compares the skill and its nine reference pages in
  `~/.claude/skills` with the files in the release commit.
- `analysis-ready` builds a small library in a temporary directory, asks REA to
  identify its format and architecture, then checks the public name with LLVM.
- `formats-ready` checks the other readers, imports the Python modules, queries
  an in-memory SQLite database and reads a Java archive and a WebAssembly
  module. A missing command is named in the output.
- `providers-ready` asks REA to check the local Ghidra, Kuna and JADX integrations,
  verify the Apktool version and read a named export with WABT.

The [guide to comparing builds](../plugins/reverse-engineer-sample/guide.md)
walks through the separate sample and the included tools. The job installs
the skill in the guest. The agent calls the local CLI. The host's clients and
their server settings stay as they were.

`spwn checks run --on edit` asks the tools themselves, through `job-check`
and, for Reverse engineer, `rea-check`. The exercises range from opening a page
or building a program to reading a number in a picture or drawing a chart in a
notebook. HyperFrames examines itself and renders no video. Run `job-sample` to
see one rendered.

A check never reads the sample, and it runs none of your files. Each tool
starts in an empty folder that is also its home, so a `json.py`, a startup
file or an `.npmrc` of yours stays out. Claude alone sees your home, to say
whether it is signed in. Where a machine runs no program from `/tmp`, the small
program the compiler built runs from a scratch folder in `~/.local/share`.
Docker is asked at its usual address, whatever context you chose.

The installers and the sample look for a command in the system folders first,
then in `~/.local/bin`, so a `tar` or an `env` of yours there is not the one that
runs. While an installer builds, the package managers have an empty home and
read none of your settings. The notebook uses the Python that uv downloads for
it, never the one of the system. The sample runs in your home and writes in
`~/work/sample`.

## Privacy and sign-in

Use the commands in `~/.local/bin` for both checks and normal work.
The launchers disable [Claude metrics and error reporting](https://code.claude.com/docs/en/env-vars),
[RTK telemetry](https://github.com/rtk-ai/rtk/blob/develop/docs/TELEMETRY.md),
and [Bun crash uploads](https://bun.com/docs/runtime/environment-variables).
They also set the switches of [GitHub CLI](https://cli.github.com/manual/gh_help_environment)
and [Docker CLI](https://docs.docker.com/engine/cli/otel/) for later versions.
[HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/docs/packages/cli.mdx)
also saves the opt-out in its own configuration. Running an underlying
binary directly bypasses its launcher. Updates, package downloads and
signed-in work can still contact external services.

Once Claude is signed in, you can ask it to help with your own files.
Check the installed skills under `~/.claude/skills` before using private data.

Account references describe what to connect. Listing, creating and applying
a job never grant a vault item or start an interactive login. Keep credentials
out of the file. In the new guest, sign in with `claude auth login`, and for
the developer job use `gh auth login` too. Run the checks again. Verify the
actual accounting service, bank and warehouse in their own tools.
Spwn has no sign-in reader for those services.

### What a job shows of its skills

The [video job card](video-editor/job.yaml) is an example of what
`library.list` reads from each built-in job's folder. The first tag selects
the sector. The other tags help with search. `skills` names three to five of the
skills the job installs, the ones a person is shown. Their sentences come from
the plugins that install them, so write them there in plain words. Name no
program, and no skill that mostly needs an account the job does not bring:
`media-use` is installed for videos but not shown, as its music, pictures and
best voices ask for a HeyGen sign-in.

A preview still needs verification on the target VM. Copying a Machinefile gives
you just the file. The built-in proof status stays with the original.

### What still needs the network

The spreadsheet, PDF and chart skills write with Python. The bookkeeper and the
data analyst get the ones for spreadsheets and charts with the job, as Ubuntu
packages, so the first of either needs no network. The PDF skill fetches
`pypdf`, `pdfplumber` and `pdf2image` the first time, and its sentence says so:
Ubuntu 24.04 has no package of the last two, and its `pypdf` 4.0.2 is too old
for the skill to fill a form. `markitdown`, for a quick look at a workbook, is
fetched too.

### When a sentence may change

Once a release has shipped a file of the store, its sentences stay as they are
until what it does changes too. So do the comments of a script it ships, such as
a plugin's `scripts/install.sh`, and the spaces at the ends of its lines. A machine records the sum of each whole file,
so a new word alone would install the plugin again. The
[sums of the last release](../../specs/plugins/worded/shipped.json) hold this. They
are recorded again [at each release](../../../docs/guides/release.md#how-do-i-prepare-the-commit).

## What stays on the host?

The [original fleet targets](../../../apps/engine/specs/whole/fleet/held.test.ts)
also name seven things the store cannot supply.

- For `disk-encrypted`, verify FileVault on the Mac holding the disk before
  using private data. A guest has no way to attest host encryption.
- For `encrypted-dns`, review and install the provider's profile on the Mac
  yourself. For `spotlight-exclude`, use the Mac's Spotlight privacy controls.
- Install `rex` from a source you trust. For `tailscale-cli`, use the command
  supplied with the Mac app. Neither has a supported store installer here.
- If you need a standalone `tart` or `tart-launcher`, install it separately
  using the publisher's instructions. Spwn manages its own bundled Tart.
