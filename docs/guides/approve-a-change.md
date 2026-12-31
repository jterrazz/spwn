# Approve a change

Read what Spwn is about to do, say yes to exactly that, and know what can run when you are not
there. The examples use a machine named `dev` that
[follows a file](../start/inspect-a-machine.md).

Spwn asks in one of three ways. `--help` on the full command says which one it wants.

| You type                      | You are saying                                                |
| ----------------------------- | ------------------------------------------------------------- |
| `--yes`                       | I accept what you just told me would happen.                  |
| `--confirm dev`               | I typed the exact name of what goes. Here, the machine `dev`. |
| `--seen` followed by a digest | I read this plan. If it is no longer the same, stop.          |

## Apply a file you have read

1. **Read the plan.** Look at `data.machine`, `data.file`, each step and any notice.

    ```sh
    spwn machinefile plan --on dev --json
    ```

2. **Approve that plan.** Put the `data.digest` you read in the shell variable `digest`. Keep the
   same machine, file and options.

    ```sh
    spwn machinefile apply --on dev --seen "$digest" --yes
    ```

3. **Plan again.** No step left means the machine matches the file. A failed step stops its own
   part of the file and whatever depends on it. The other parts can still land.

If `dev` follows no file, name the same file on both commands. A plan with admin steps also asks
for your authorization before the first step.

| Refusal                    | What happened                                                  |
| -------------------------- | -------------------------------------------------------------- |
| `machinefile.unseen`       | You gave no digest. Nothing ran, and the answer shows the plan |
| `machinefile.plan-changed` | The plan is no longer the one you read. Nothing ran            |

An apply with `--remove` needs the digest and the machine's name. The refusal gives both, in one
command you can paste after you read the plan.

**Do not approve a preview that ends in an ellipsis.** The digest covers every step, including
those the preview cut off. Read them all with `spwn machinefile plan --json`.

### Apply part of the plan

A Machinefile is made of keys, such as `plugins` or `settings`. `--only` takes some of them and
leaves the rest for later:

```sh
spwn machinefile plan --on dev --only plugins --json
spwn machinefile apply --on dev --only plugins --seen "$digest" --yes
```

- List several keys with commas and no spaces, in the same order on both commands. The list is
  part of what the digest covers.
- A key brings all its work. Name only keys that have some, and add any dependency the plan reports.
- **Leaving out `--only` takes everything.** If you want nothing, do not apply.

The choice counts for this one apply. To leave something out for good, edit the file.

### Include removals

Take a plugin out of the file, and an ordinary plan does not mention it: Spwn does not remove
things unless you ask. Ask **without** `--seen` first, to get the list:

```sh
spwn machinefile apply --on dev --remove --confirm dev
```

Read every addition and removal. A command of several lines is said by how many it has. Then
repeat the same command with `--seen` and the digest it gave you. `--yes` cannot stand in for the machine's name here.

If the list would pass 4,096 characters, Spwn refuses with `machinefile.preview-too-large` and
gives no digest, in JSON and in the window too. Narrow the work with `--only` and ask again.

### Remove an inherited setting

A setting can come from [several levels](../../packages/core/machine/setting/README.md#which-choice-wins).
Take away a shared choice and other machines may change with it, so Spwn can ask for both
`--seen` and `--yes`. Check which machines are affected, and what value they fall back to.

## Check the schedule

A machine can follow its file at night, without you. What the night may do depends on where the
file lives.

| The file is                                     | At night Spwn                                                |
| ----------------------------------------------- | ------------------------------------------------------------ |
| Yours, a project's, or one that ships with Spwn | Updates plugins it already installed. New work waits for you |
| Shared, from a source you added                 | Applies the whole file, including keys you skipped by hand   |

Following a shared file is your yes to that. `spwn machinefile follow` with `--plan` says so first.
At night Spwn never updates the source itself, removes things or takes admin rights.

Three things can surprise you:

- **Opening the app during the day can run a missed night.** The first time Spwn sees an hour, it
  only notes it. After that, missed nights count as one, and it runs soon after you open the app.
- **An interrupted night tries once more.** One that finished, even with a failure, does not.
- **The storage key can empty caches.** Below its free-space limit it clears what
  `spwn storage free` clears, without that command's questions. On This Mac that includes the
  whole `.cache` folder. Check [what a cleanup removes](../../packages/extensions/machines/storage/README.md#what-will-a-cleanup-remove)
  before you follow such a file.

To see what last night left for you, run `spwn machinefile list --on dev`. To stop the nights, write
`update-at: never` in the file. If neither the file nor its parents set an hour, use
`--no-nightly` on `spwn machinefile follow`. Following again with no schedule flag keeps the
old hour. [All the rules of a night](../../packages/core/machine/machinefile/README.md#when-is-a-file-followed)
are with the code.

## Install one plugin

You can add a tool without a file. Read the plan, then type the plugin's name again:

```sh
spwn plugins plan git --on dev
spwn plugins install git --on dev --confirm git
```

`--seen` is optional here. Without it, you approve the plan as it stands when the command runs.

- **A plugin can carry its own script.** Read the path, the digest and the lines the plan shows. If the
  [script](../../packages/core/plugin/README.md#how-do-i-add-an-installer-file) that a step runs changes,
  the digest you had no longer counts.
- **A script behind a web address can change after you read it.** Both plans download it, show its
  address and never its text, and count its bytes in the digest. Give that digest with `--seen`, and
  Spwn runs those bytes or refuses. Without it, Spwn runs what the address serves at that moment.
  See [what a plan covers](../../packages/core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover).
- **`spwn plugins move` asks nothing.** It installs the new copy, checks it, then removes the old one.
  If it fails you may have both, and the answer names what is left. Check
  [which manager wins](../../packages/core/machine/plugin/README.md#which-manager-wins) first.

## Can I keep or rebuild it?

A machine made with `--ephemeral` is a throwaway. To keep it, and lose nothing on it:

```sh
spwn machines keep dev
```

**A cleanup you run does not wait.** With no name, `spwn machines cleanup` can take every stopped
throwaway, even one made today. Read the list before you give `--yes`.
[Server mode](../../packages/extensions/machines/servers/README.md) does not protect a machine from it. Before you
give a deleted machine's id to a new one,
[check for remaining grants](../../packages/core/engine/vault/README.md#before-reusing-a-machine-id).

**Rebuild is not available yet.** `spwn machines rebuild dev` answers `machine.rebuild-unavailable`
with exit 2, whatever you confirm, and a paired Mac cannot run it either. Leave the machine as it
is and make a new one from the same file with `spwn machines create <name> --from <machinefile>`.
[ADR-042](../decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md) says what
is missing.

## When can Spwn delete a disk on its own?

Only if you turn on one of two rules. Both start off.

| Rule          | What it can delete                                    |
| ------------- | ----------------------------------------------------- |
| `old-benches` | Stopped throwaway machines older than a day           |
| `images`      | System images it fetched that nothing uses, on Sunday |

**Leave both off if anything else creates machines on this Mac.** Spwn recognises a disk by an
identity the file system gives it. Some file systems give an old identity to a new disk, so Spwn
could erase the wrong one.

A choice you made earlier survives a
[normal reset](../../packages/core/engine/memory/README.md#what-does-reset-erase). To make sure, run this on
the Mac itself:

```sh
spwn rules disable old-benches --yes
spwn rules disable images --yes
spwn rules list
```

Both rows say `no`. To read a rule's warning before you turn it on, run
`spwn rules enable images` or `spwn rules enable old-benches` with nothing after it. At a
terminal, press Enter alone to leave it off. [ADR-044](../decisions/044-upkeep-rules.md) lists
the checks made before a deletion.

## When you approve from a script

- **At a terminal, a missing name or yes is asked for once.** Spwn says what goes and waits. Any
  other answer changes nothing.
- **Type nothing before the question.** If you typed or pasted anything before it, Spwn asks
  nothing and changes nothing. Run the command again.
- **Once the question is on the screen, what comes is your answer.** That is true of a paste too:
  its first line can say yes for you.
- **A script is not asked.** It gets exit 2, and must give `--confirm` or `--yes` itself.
- **Only a bare `--yes` counts.** `--yes=true`, `--yes=false` and `--yes=` are refused, even next
  to a bare one.
- **Put options before `--`.** What follows it is passed on as arguments.

## Next

- [What Spwn trusts](../concepts/trust.md) says what a yes does not protect you from.
- [Commands](../reference/commands.md) lists the exact consent each command asks for.
