# Approve a change

Use the command line to decide which work Spwn may do on a machine.

| Decision                 | Check                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------- |
| Give consent             | [What does the command ask for?](#what-does-the-command-ask-for)                   |
| Run a Machinefile        | [Which steps have I read?](#which-steps-have-i-read)                               |
| Keep a throwaway machine | [Can I keep or rebuild it?](#can-i-keep-or-rebuild-it)                             |
| Allow unattended work    | [When can Spwn delete a disk on its own?](#when-can-spwn-delete-a-disk-on-its-own) |

## What does the command ask for?

Read the command's `--help` and check the target. A command may need more than one answer.

| Input                         | Meaning                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `--yes`                       | I accept the stated consequence. Pass the flag by itself.                       |
| `--confirm dev`               | I typed the exact name or word the command asks for. Here the machine is `dev`. |
| `--seen` followed by a digest | I read this particular plan. A changed plan requires another review.            |

**Only a bare `--yes` gives consent.** `--yes=true`, `--yes=false` and `--yes=` all cause a
refusal, even alongside a bare `--yes`. Put options before `--`. Words after it are arguments.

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

If the digest is missing, Spwn shows the plan and refuses to apply it.
If it changed, `machinefile.plan-changed` stops the apply before any step runs.
A plan with admin steps also needs authorization before the first step.

### Apply part of the plan

Use `--only` with a comma-separated list of distinct keys that have work.
A choice includes all the work of a key. Resolve any missing dependencies the plan reports.
Review the selected plan and keep the same list in the same order on apply.
The digest covers this selection for one apply. Following the file still covers the whole file.

### Include removals

An ordinary plan leaves out the work of taking back items that disappeared from the file.
To review that work, ask for a removal **without** `--seen`.

```sh
spwn machinefile apply --on dev --remove --confirm dev
```

Expect a refusal with the plan and its digest. Read the removals as well as the additions.
Only if you want both, repeat the same command with `--seen` and that digest.
`--yes` cannot replace the machine's name here.

## Can I keep or rebuild it?

`spwn machines keep dev` clears the throwaway mark on the existing machine.
Repeating it leaves the machine as it is. The window asks before keeping a local guest.

**Rebuild is closed.** `spwn machines rebuild dev` returns `machine.rebuild-unavailable`
with exit 2, even with `--confirm dev`. A paired Mac cannot run it.
Leave the existing machine and disk in place.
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

Run `spwn rules list` on this Mac. A saved choice survives a reset.
To turn the rules off and check the result, run the following locally.

```sh
spwn rules disable old-benches --yes
spwn rules disable images --yes
spwn rules list
```

Look for `no` on both rows. To review a rule before enabling it, run
`spwn rules enable images` or `spwn rules enable old-benches` without consent.
Each stops with its warning. Enabling either requires a separate local command with a bare
`--yes`. See [ADR-044](../decisions/044-upkeep-rules.md) for the checks before deletion.
