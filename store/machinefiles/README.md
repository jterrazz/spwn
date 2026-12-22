# machinefiles

A computer for a job, with its starting image, tools, skills and checks.

## Pick a computer

Start with a clean Ubuntu 24.04 guest on Apple silicon. The file suggests
the processor count, memory and disk. Choose a disk at least as large as the
image. Each job includes Git, Claude Code, RTK and skills for the work.

| Job                                       | Try the sample                                                         | What needs a person                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [Developer](developer.yaml)               | Fix a failing test in a small Git repository and review the diff.      | Sign in to GitHub, set your Git identity and check Docker access.                                                                           |
| [Customer support](customer-support.yaml) | Sort three tickets by impact and draft a reply.                        | Verify your help desk and review replies before sending.                                                                                    |
| [Data analyst](data-analyst.yaml)         | Group sales in DuckDB and draw a chart in a Python notebook.           | Verify read-only access to the warehouse.                                                                                                   |
| [Bookkeeper](bookkeeper.yaml)             | Compare a statement with receipts and list missing or unequal amounts. | Verify host encryption and read-only access. Keep payments and filings with a person.                                                       |
| [Video editor](video-editor.yaml)         | Cut two pictures together and add captions.                            | Check media rights and the [Remotion license](https://www.remotion.dev/docs/license). Your team may need a company license to use Remotion. |

## Start a job

On a Mac with the Ubuntu image available, choose a new machine name.
This example uses `edit`. [Review the plan](../../docs/guides/approve-a-change.md)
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

Look for the Downloads line in the file preview. Inspect the JSON steps and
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

| Job              | Additional verified downloads                                              | Still selected during setup                                                                                     |
| ---------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Developer        | Agent Browser 0.45.1, Chromium 1208, Node 24.22.2, Bun 1.5.0 and uv 0.14.0 | Ubuntu packages including the compiler, Docker and GitHub CLI                                                   |
| Customer support | Agent Browser 0.45.1 and Chromium 1208                                     | Ubuntu packages including browser libraries                                                                     |
| Data analyst     | uv 0.14.0, DuckDB 2.0.1 and JupyterLab 4.7.0                               | Ubuntu packages including PostgreSQL client, Python 3.12 patch release and JupyterLab dependencies chosen by uv |
| Bookkeeper       | Agent Browser 0.45.1, Chromium 1208 and uv 0.14.0                          | Ubuntu packages including Calc, Poppler and Tesseract                                                           |
| Video editor     | Node 24.22.2, Chromium 1208 and HyperFrames 0.10.41                        | Ubuntu packages including fonts and FFmpeg, plus npm dependencies of HyperFrames                                |

Node uses the release SHA-256 list. The other pinned tools use GitHub
release hashes, the PyPI wheel hash or npm's SHA-512 integrity value.
Trust in the publishing accounts, package indexes and dependency resolvers
remains necessary. The Chromium hash comes from measuring the Playwright
Linux arm64 archive. It detects later changes but supplies no independent
publisher signature. The shell lives in `~/.local/share/browser-shell-1208`.
Its `chrome-linux/headless_shell` is the target of `~/.local/bin/chromium`.
A cache cleanup leaves it in place. If that path is occupied, inspect it
before proceeding. A settled install record can skip a missing file.

If you approve the full plan, replace `DIGEST` with its digest. Review any new
plan from the beginning. An empty plan means no more installation steps are
pending. A sign-in or tool check can still need attention.

```sh
spwn machinefile apply --on edit --seen DIGEST --yes
spwn machinefile plan --on edit
spwn checks run --on edit
```

## Try the tools

Read [the quick start](../plugins/job-workspace/start.md) in `~/work/start.md`.
Inspect `~/work/sample/run.sh`, then run these commands **in the guest**.
The scripts use fictional data. They need no account and make no model call.

```sh
export PATH="$HOME/.local/bin:$PATH"
sh ~/work/sample/run.sh
```

All examples keep their inputs and results in `~/work/sample`. Reruns replace
the results. Keep your work elsewhere. Remove that folder when finished.
Applying the job again can restore its managed files.

| Script                                            | Open in the sample folder                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| [Developer](../plugins/developer-sample/run.sh)   | `basket/`, `change.diff` and the scripted checks in `review.txt`                |
| [Support](../plugins/support-sample/run.sh)       | `queue.json` and the unsent `draft.txt`                                         |
| [Analyst](../plugins/notebook-sample/notebook.sh) | `table.csv`, `sales.ipynb` and `chart.svg`                                      |
| [Bookkeeper](../plugins/bookkeeper-sample/run.sh) | `receipts.pdf`, the OCR text in `scanned.txt` and `reconciliation.txt` in cents |
| [Video](../plugins/video-sample/render.sh)        | `preview.mp4`, four seconds at 24 frames per second, and `doctor.json`          |

Run `spwn checks run --on edit` again from the Mac, replacing `edit` with
your machine name. The notebook and video checks read the last sample
results. A successful kernel returns 42. A video receipt requires a complete
decode and exactly 96 frames. These files can go stale. Rerun after changing
the tools or output. A check never starts a notebook or a render.

## Privacy and sign-in

Use the commands in `~/.local/bin` for both checks and normal work.
The launchers disable [Claude metrics and error reporting](https://code.claude.com/docs/en/env-vars),
[RTK telemetry](https://github.com/rtk-ai/rtk/blob/develop/docs/TELEMETRY.md),
[Bun crash uploads](https://bun.com/docs/runtime/environment-variables),
[GitHub CLI telemetry](https://cli.github.com/manual/gh_help_environment)
and [Docker CLI metric export](https://docs.docker.com/engine/cli/otel/).
[HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/docs/packages/cli.mdx)
also saves the opt-out in its own configuration. Running an underlying
binary directly bypasses its launcher. Updates, package downloads and
signed-in work can still contact external services.

Once Claude is signed in, you can ask it to help with your own files.
Check the installed skills under `~/.claude/skills` before using private data.

The [video job card](video-editor/job.yaml) is an example of what
`library.list` reads from each built-in job's folder. The first tag selects
the sector. The other tags help with search. A preview still needs verification
on the target VM. Copying a Machinefile gives you just the file. The built-in
proof status stays with the original.

Account references describe what to connect. Listing, creating and applying
a job never grant a vault item or start an interactive login. Keep credentials
out of the file. In the new guest, sign in with `claude auth login`, and for
the developer job use `gh auth login` too. Run the checks again. Verify the
actual help desk, accounting service, bank and warehouse in their own tools.
Spwn has no sign-in reader for those services.

## What stays on the host?

The [original fleet targets](../../app/engine/specs/whole/fleet/held.test.ts)
also name seven things the store cannot supply.

- For `disk-encrypted`, verify FileVault on the Mac holding the disk before
  using private data. A guest has no way to attest host encryption.
- For `encrypted-dns`, review and install the provider's profile on the Mac
  yourself. For `spotlight-exclude`, use the Mac's Spotlight privacy controls.
- Install `rex` from a source you trust. For `tailscale-cli`, use the command
  supplied with the Mac app. Neither has a supported store installer here.
- If you need a standalone `tart` or `tart-launcher`, install it separately
  using the publisher's instructions. Spwn manages its own bundled Tart.
