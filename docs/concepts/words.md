# The words of Spwn

A few words cover most of what you read here. They all appear in the story of one computer,
called `lab`.

## A machine is a computer Spwn knows

`lab` is a _machine_. So is the Mac you hold, which Spwn calls This Mac. A virtual machine
that Spwn made is also called a **guest**, because it lives on a Mac.

```sh
spwn machines create lab --from @spwn/developer
```

A machine made with `--ephemeral` is a throwaway: a clean-up may delete it once it is stopped. The code
calls it a bench. `spwn machines keep lab` turns a throwaway into one that stays.

## An image is what it starts from

`lab` begins as a copy of `@spwn/ubuntu-24.04`, a bare Ubuntu. That is its **image**. Changing the
image later does not change `lab`, because it has its own disk.

## A Machinefile says what it should have

`@spwn/developer` is a **Machinefile**. Here is most of it:

```yaml
kind: machinefile
image: '@spwn/ubuntu-24.04'
size: { cpus: 4, memory: 8G, disk: 64G }
packs:
    - '@spwn/job-base'

plugins:
    - '@spwn/gh'
    - '@spwn/fd'
    - '@spwn/build-essential'
    - '@spwn/docker'
    - '@spwn/developer-sample'

checks:
    claude-auth: signed-in
    compiler-ready: ok
    docker-daemon: answers
    disk-used: under-80
```

[The whole file](../../store/machines/machinefiles/developer.yaml) is a few lines longer. `image` and `size`
count once, at creation. `packs` and `plugins` say what to install. `checks`
says what must be true afterwards, so "it is set up" is something Spwn can read.

A machine **follows** a file when Spwn remembers that the two go together. Following installs
nothing by itself.

## A plan is the difference, and you approve it

The **plan** lists the steps between what `lab` has and what the file says. Its **digest** is a
short code made from those steps. You approve that digest, so a step that appears between your
reading and your yes stops the apply. [Approve a change](../guides/approve-a-change.md) shows it.

## A plugin is one thing a machine can have

`@spwn/docker` is a **plugin**: a small file that says how to install one tool, set one setting,
or place one skill for an agent. [Git](../../store/machines/plugins/git.yaml) is twelve lines.

A **pack** is a list of plugins under one name. `@spwn/job-base` brings Git, search and the rest
that every job wants, so a Machinefile does not repeat them.

## The store ships with Spwn, the Library is all you can use

The images, plugins, packs and Machinefiles that come with Spwn are its **store**. Their names
start with `@spwn/`. The **Library** is wider: the store, your own files under a bare name, and
sources you share with others under `@<source>/`.

```sh
spwn library list
```

## An extension is something Spwn can do

This is the difference people miss. A **plugin** gives something to a machine. An
**extension** gives something to Spwn.

| You want                             | It is        | Example                                                       |
| ------------------------------------ | ------------ | ------------------------------------------------------------- |
| Docker on `lab`                      | A plugin     | [`docker.yaml`](../../store/machines/plugins/docker.yaml)     |
| Spwn to show which ports `lab` opens | An extension | [`ports`](../../packages/extensions/machines/ports/README.md) |

Seven extensions ship today: accounts, activity, automations, awake, ports, servers and storage.

## Three words you meet only in the code

- **Core**: what Spwn is with every extension removed. It knows machines, images, plugins and plans.
- **Primitive**: a part that stands alone and could serve something other than machines. The
  [journal](../../packages/primitives/journal/README.md), which records what happened, is one.
- **Brick**: any unit with a declaration, a README and a public boundary.
  [The map](../reference/map.md) lists them all.

## Next

- [Your first machine](../start/first-machine.md) makes `lab` for real.
- [Architecture](architecture.md) follows one command through the engine, core and extensions.
- [Commands](../reference/commands.md) has every verb you can use on these words.
