# Approve a change

Use the command line to decide which work Spwn may do on a machine.

| Decision                  | Check                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------- |
| Give consent              | [What does the command ask for?](#what-does-the-command-ask-for)                   |
| Run a Machinefile         | [Which steps have I read?](#which-steps-have-i-read)                               |
| Keep a throwaway machine  | [Can I keep or rebuild it?](#can-i-keep-or-rebuild-it)                             |
| Check scheduled work      | [What can run later?](#check-the-schedule)                                         |
| Allow unattended deletion | [When can Spwn delete a disk on its own?](#when-can-spwn-delete-a-disk-on-its-own) |

## What does the command ask for?

Read `--help` on the full command name and check the target. A command may need more than one answer.

| Input                         | Meaning                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `--yes`                       | I accept the stated consequence. Pass the flag by itself.                       |
| `--confirm dev`               | I typed the exact name or word the command asks for. Here the machine is `dev`. |
| `--seen` followed by a digest | Compare the plan with this digest. A mismatch stops the steps.                  |

**When asked for `--yes`, only a bare flag counts.** `--yes=true`, `--yes=false` and `--yes=` all cause a
refusal, even alongside a bare `--yes`. Put options before `--`. Words after it are arguments.

**At a terminal, a missing name, word or yes is asked for once.** The command says what
goes, then waits for you to type it. A missing `--yes` is asked for the same way:
type `yes`, then Enter. What you typed or pasted before the question showed is dropped. Anything
else changes nothing. A script gets exit 2 and gives
`--confirm` or `--yes`.

### Install a plugin

For a direct `spwn plugins install`, type the plugin name again with `--confirm`.
The optional `--seen` checks the machine name and ordered steps shown by
`spwn plugins plan`. Omitting it allows the current plan to run after confirmation.

For [installer files](../../core/plugin/README.md#how-do-i-add-an-installer-file),
review the path, plugin digest and lines shown in the plan. A missing file
blocks planning. When the plan shows a script step for that plugin, changing
an installer invalidates the previous `--seen`. A package manager step can
stay the same after an unused installer changes, as with Git on Linux
through APT. The shell runs the contents read for the plan. Anything it
downloads can still change.

**A script URL can serve different bytes under the same direct plugin digest.**
`spwn plugins plan` checks no downloaded body. Machinefile planning can fetch
the script and include it in the command arguments. Keep plans private.
Read [what you trust on install and update](../../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover)
before approving a plugin that downloads a script.

**`spwn plugins move` asks for no typed confirmation.** It installs and checks the new
copy before removing the old one. A failure can leave both copies, and the
answer names what is left. Check [the manager policy](../../core/machine/plugin/README.md#which-manager-wins)
before switching.

## Which steps have I read?

The examples use a machine named `dev` that [follows a file](../start/inspect-a-machine.md).
If it follows none, name the same file on both commands.

### Apply the file

1. Read the plan. Check `data.machine`, `data.file`, each step and any notices.

    ```sh
    spwn machinefile plan --on dev --json
    ```

2. If you want all those steps, set the shell variable `digest` to the `data.digest` you read.
   Keep the same target, file and options.

    ```sh
    spwn machinefile apply --on dev --seen "$digest" --yes
    ```

3. Read the result and plan again. A failed step can leave other keys applied.
   A key that depends on a failed key waits. Review what remains before retrying.

For a manual apply with consent but no digest, Spwn refuses with
`machinefile.unseen`. The digest covers every step, even if the preview
ends in an ellipsis. **Do not approve a truncated preview.**
If it changed, `machinefile.plan-changed` stops the apply before any step runs.
A plan with admin steps also needs authorization before the first step.

### Apply part of the plan

**Omitting `--only` selects all work in the phase.** If you want no keys, skip
apply. To choose some, pass `--only` a comma-separated list of distinct keys
that have work.
A choice includes all the work of a key. Resolve any missing dependencies the plan reports.
Review the selected plan and keep the same list in the same order on apply.
The selection affects this manual apply only. Edit the file for a lasting exclusion.

### Check the schedule

A [scheduled run](../../core/machine/machinefile/README.md#when-is-a-file-followed)
reads the **whole current followed file** and supplies its own digest.
It can apply keys you skipped and new values from a shared source after a
source update, without another manual review. It does not update the source
itself, request admin rights or opt into `--remove`.

**Reopening during the day can run missed work.** The first observation
records the hour without running. After that, one or more missed nights
run once on the next eligible beat. An interrupted night can retry once
before the next occurrence. A completed refusal or failure ends that night.

Check the [storage key](../../extensions/storage/README.md#what-will-a-cleanup-remove)
before applying or following a file. Below the free-space threshold it can
clear the same caches as `spwn storage free`, including the whole `.cache` on
This Mac, without the folder and consent flags of that command.

Set `update-at: never` in the file to stop scheduled work. If the file and
its parents have no schedule, use `--no-nightly` on `spwn machinefile follow`.
Leaving off the schedule flags can retain an earlier hour.

### Include removals

An ordinary plan leaves out the work of taking back items that disappeared from the file.
To review that work, ask for a removal **without** `--seen`.

```sh
spwn machinefile apply --on dev --remove --confirm dev
```

For removals, the engine refuses to issue or accept a digest if the preview
would exceed 4,096 characters. This also applies to JSON and the window.
On `machinefile.preview-too-large`, narrow the work with `--only` and
request a complete preview with a fresh digest. Read every addition and
removal before repeating the same options with `--seen` and that digest.
`--yes` cannot replace the machine's name here.

### Remove an inherited setting

Read [setting levels](../../core/machine/setting/README.md#which-choice-wins)
first. Removing a shared choice or returning to inheritance can require
both `--seen` and bare `--yes`. Check the affected machines and the fallback
before repeating the command with its digest.

## Can I keep or rebuild it?

`spwn machines keep dev` clears the throwaway mark on the existing machine.
Repeating it leaves the machine as it is. The window asks before keeping a local guest.

**Manual cleanup has no one-day wait.** Without a machine name,
`spwn machines cleanup` can target every stopped throwaway. Check the list
before giving `--yes`. [Server mode](../../extensions/servers/README.md)
does not keep a machine. After deletion,
[check for remaining grants](../../core/engine/vault/README.md#before-reusing-a-machine-id)
before reusing its id.

**Rebuild is not available yet.** `spwn machines rebuild dev` returns
`machine.rebuild-unavailable` with exit 2, even with `--confirm dev`. A paired
Mac cannot run it. Leave the machine and its disk in place, and make a new one
from the same Machinefile with `spwn machines create <name> --from <machinefile>`.
[ADR-042](../decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md)
explains the missing guarantees.

## When can Spwn delete a disk on its own?

**Leave both rules off if anything else creates machines on this Mac.**
Some file systems reuse the disk identity Spwn recorded.
Automatic deletion could erase a replacement disk.

| Rule          | What it can delete                         | Initial choice |
| ------------- | ------------------------------------------ | -------------- |
| `old-benches` | Stopped throwaway benches older than a day | Off            |
| `images`      | Unused fetched system images on Sunday     | Off            |

Run `spwn rules list` on this Mac. A saved choice survives a [normal reset](../../core/engine/memory/README.md#what-does-reset-erase).
To turn the rules off and check the result, run the following locally.

```sh
spwn rules disable old-benches --yes
spwn rules disable images --yes
spwn rules list
```

Look for `no` on both rows. To review a rule before enabling it, run
`spwn rules enable images` or `spwn rules enable old-benches` without consent.
At a terminal, each says its warning and asks for `yes`: press Enter alone to
leave the rule off. In a script, each stops with its warning, and enabling takes a local command
with a bare `--yes`. See [ADR-044](../decisions/044-upkeep-rules.md) for the checks before deletion.
