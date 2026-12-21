# machinefiles

A computer for a job, with its starting image, tools, skills and checks.

## Pick a computer

Each job starts on Ubuntu 24.04 for Apple silicon. The file sets the suggested
processor count, memory and disk. You can change them at creation. Use a disk
at least as large as the image. Every job includes Git, Claude Code and skills
installed under `~/.claude/skills` from specific repository commits.

| Job                                       | Work to try                                                           | What needs a person                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [Developer](developer.yaml)               | Build and test a change, then prepare a review.                       | Connect GitHub, set your Git identity and check Docker access before using containers.                     |
| [Customer support](customer-support.yaml) | Triage a ticket and draft a reply.                                    | Sign in to your help desk, verify the workspace and review replies before sending.                         |
| [Data analyst](data-analyst.yaml)         | Query a table with DuckDB and try a Python notebook.                  | Verify that your warehouse role has read-only access.                                                      |
| [Bookkeeper](bookkeeper.yaml)             | Extract text from a receipt and reconcile it in a spreadsheet.        | Verify the host disk is encrypted and connect read-only accounts. Keep payments and filings with a person. |
| [Video editor](video-editor.yaml)         | Render a title card with HyperFrames and inspect the resulting video. | Check the terms of any media and third-party skills you use.                                               |

## Start a job

On a Mac with the Ubuntu image already available, choose a new machine name.
This example uses `edit`. [Review the plan](../../docs/guides/approve-a-change.md)
and the installer sources before allowing the work.

```sh
spwn library list --source spwn --kind machinefile
spwn library show @spwn/video-editor
spwn machines create edit --from @spwn/video-editor
spwn machines start edit
spwn machinefile validate @spwn/video-editor --on edit
spwn machinefile plan --on edit
```

If you approve the full plan, replace `DIGEST` with its digest. Review any new
plan from the beginning. An empty plan means no more installation steps are
pending. A sign-in or tool check can still need attention.

```sh
spwn machinefile apply --on edit --seen DIGEST --yes
spwn machinefile plan --on edit
spwn checks run --on edit
```

## Try the tools

Each job installs [a quick start](../plugins/job-workspace/start.md) at
`~/work/start.md` in the guest. It explains how to select the installed
tools in your shell. On Ubuntu for Apple silicon, the browser comes from
Playwright. Use the path in the quick start for Agent Browser or HyperFrames.

The notebook and video jobs include small examples. Inspect the files and
run the command for your job **in the guest**. Each run replaces the previous
sample results. Save your own work under different names.

| Job          | Run in the guest                                                  | What the check reads                                                                                                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data analyst | [`sh ~/work/notebook.sh`](../plugins/notebook-sample/notebook.sh) | The script starts a Python kernel and records success in `~/work/kernel.txt` only if a notebook cell returns 42. A separate live DuckDB query checks the same calculation in memory.                                                                                       |
| Video editor | [`sh ~/work/render.sh`](../plugins/video-sample/render.sh)        | The script verifies telemetry is off, saves the doctor report in `~/work/doctor.json` and renders [a title card](../plugins/video-sample/index.html) to `~/work/preview.mp4`. FFprobe decodes and counts the frames. Four seconds at 24 frames per second gives 96 frames. |

Run the checks again from the Mac, replacing `edit` with your machine name.

```sh
spwn checks run --on edit
```

The kernel and doctor results describe the last sample run. They are unknown
until you run it. Rerun the example after updating the tools. Reading a check
never starts a notebook or a render.

## Connect accounts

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
