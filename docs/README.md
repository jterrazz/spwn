# The manual

Every page about Spwn, by what you came to do. New here? The README at the root of the
repository says what Spwn is, then [Inspect a machine](start/inspect-a-machine.md) shows it to you
without changing anything.

## Start

- [Inspect a machine](start/inspect-a-machine.md): find a machine and read what its file would change.
- [Your first machine](start/first-machine.md): make a computer for a job, check it, then delete it.

## Do something

- [Approve a change](guides/approve-a-change.md): read a plan, say yes to it, and know what can run without you.
- [Update Spwn](guides/update.md): put the latest version in place of yours, with your machines kept.
- [Develop](guides/develop.md): find who owns a change, build, and regenerate the pages.
- [Test](guides/test.md): choose the smallest proof of a change, and run it on Linux.
- [Test on a real system](guides/test-on-a-real-system.md): the few proofs that need a throwaway guest or a Mac.
- [Release](guides/release.md): rehearse a build, sign it, publish it and check the download.

## Understand

- [The words of Spwn](concepts/words.md): machine, Machinefile, image, plugin, pack and extension, on one example.
- [Architecture](concepts/architecture.md): one command followed from the terminal to the machine.
- [What Spwn trusts](concepts/trust.md): the Mac account, the build, and what a pairing gives.
- [What Spwn cannot do yet](concepts/limits.md): the limits to know before real work.
- [Licenses](concepts/licenses.md): the work of other people that a release holds, and its terms.

One design that is not built:

- [One MCP server per machine](concepts/mcp.md): how an agent could ask a machine what it offers.

## Reference

`make generate` writes these pages from the code, so nobody edits them by hand.

What you type and what you write:

- [Commands](reference/commands.md): every command, its options, and what each refusal means.
- [Configuration](reference/configuration.md): every key and its default.
- [Plugin manifest](reference/plugin-manifest.md): every field of a plugin's file.

What the code is made of:

- [Map](reference/map.md): every unit of the repository and what it owns.
- [Extension API](reference/extension-api.md): every name an extension can use.
- [API coverage](reference/api-coverage.md): which extensions and plugins use each part of the APIs.
- [Schema coverage](reference/schema-coverage.md): which document fields a test proves.
- [Link channels](reference/channels.md): what two engines compare before they talk.

## Decisions

- [Decision index](reference/decisions.md): every record with its status, generated too.
- [Decision records](decisions/): why it is built this way. Only the maintainer accepts one.
  Start a new one from [the template](decisions/_template.md).
