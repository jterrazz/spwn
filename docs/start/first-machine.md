# Your first machine

Make an Ubuntu computer set up for writing code, look inside, then delete it. Most of the time
goes into downloads.

[Install Spwn](../../README.md#install) and open it first. You also need room on the disk: this
job suggests 4 processors, 8 GB of memory and a 64 GB disk.

> `spwn machines create --help` must list `--from`. If it does not, your copy is older than this
> page: release 0.1.0 makes a machine from an image alone.

## Get the starting system

Every machine starts as a copy of an image. This one is a bare Ubuntu 24.04. Read what the
build would do, then do it:

```sh
spwn images update ubuntu-24.04 --plan
spwn images update ubuntu-24.04
```

The first command names the source and what it will create. The second downloads and prepares it.

## Choose a job and make the computer

Spwn ships five jobs. Each is a Machinefile: a starting system, tools and checks.

```sh
spwn library list --source spwn --kind machinefile
spwn library show @spwn/developer
spwn machines create lab --from @spwn/developer
spwn machines start lab
```

`lab` is running, and it follows the file. Nothing from the file is installed yet.

To give it less, add `--cpus 2 --memory 4G` to `create`.

## Read the plan, then agree

```sh
spwn machinefile plan --on lab --json
```

Read `data.steps`: these are the installs. When you agree with all of them, put the value of
`data.digest` in place of `DIGEST`:

```sh
spwn machinefile apply --on lab --seen DIGEST --yes
```

`--seen` ties your yes to the plan you read. If the plan changed since, nothing runs and you
read it again.

## See that it works

```sh
spwn machinefile plan --on lab
spwn checks run --on lab
spwn machines exec lab -- uname -a
```

The plan has no steps left. Some checks still wait for you: sign in to Claude and to GitHub, and
give your user access to Docker. Open a terminal in the machine with `spwn machines ssh lab`, then:

```sh
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
```

Restart the machine, and run the checks again.

This job brings a small sample with made-up data. [Run it](../../store/machines/machinefiles/README.md#try-the-sample)
to see the tools work together before you sign in anywhere.

## If it goes wrong

| You see              | It means                                             | Do this                                        |
| -------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| `machine.no-image`   | The image is not on this Mac yet                     | Go back to the first step                      |
| `machine.no-key`     | The app has not made the key that opens new machines | Open the app, then create again                |
| `machinefile.unseen` | You applied without a digest                         | Read the plan in the answer, then add `--seen` |
| A step failed        | Other parts of the file may be done                  | Plan again. Only what is missing comes back    |

## Delete it

This erases the machine's disk and everything on it.

```sh
spwn machines stop lab --yes
spwn machines delete lab --confirm lab
```

The image stays, so the next machine starts without that download.

## Next

- [Approve a change](../guides/approve-a-change.md) covers partial plans, nightly runs and removals.
- [Pick another job](../../store/machines/machinefiles/README.md#pick-a-computer) lists the five, and what each needs from you.
