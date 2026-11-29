# permissions

The consents the system of a machine gives Spwn, each one checked and asked for.

A permission is a consent the owner of a machine gives in the settings of its system. The brick knows which ones the program asks for, why, and whether it can do without each; it reads whether each is given, and opens the place where it is given. It never gives one.

```sh
.artifacts/go/spwn permissions list dev
.artifacts/go/spwn permissions ask dev accessibility
```

## Read it in five minutes

1. `contract/permissions.go`: two calls, `permissions.list` and `permissions.ask`, and the three ways they fail.
2. `internal/domain/permission.go`: the table of what the program asks of macOS, each with its reason and whether it is required; and the rule of what needs the owner.
3. `internal/application/permissions.go`: the machine asked once per permission; asking opens the settings; the check.
4. `composition.go`: the calls and the check, given as an `extension.Extension`, with the grant to run on a machine.

## Who reads it

- **What a machine needs from its owner**: the check `permissions` answers one finding per required permission that is not given, with the command that asks for it. The overview shows it with every other finding, and so does whatever shows what needs the owner.
- **The first launch**: the Guide of the desktop app, `app/desktop`, walks the same list, one permission a step, and reads no other source.
- **A plugin of the store**: its manifest says the permissions it needs, under the key `permissions`; the brick that installs it asks this one, in the machine it is installed on.

## Owns

- The table of consents the program asks for, by system: the name of each, its reason, whether it is required.
- Whether each is given on a machine, read from the machine each time and never remembered.
- The way each is asked for: the place of the settings that is opened.
- The finding that a required permission is missing.

## Never

- A consent given in the place of the owner: asking opens the settings, and the owner gives it there.
- A second word: it is a permission in the product, on the command line, in a manifest and in the window.
- A permission of a plugin: a manifest declares what a plugin needs, and this brick is asked for it.
- A screen: the first launch is a part of the desktop app, and what needs the owner is drawn by whoever shows the overview.

## What is a seed here

- The table holds macOS alone, and three consents; a system that asks for none owes none.
- Whether a permission is given is read by one command of the system per permission; none of the three has run on a real machine yet.
- The permissions a plugin declares are read and refused by its manifest; nothing asks for them at install yet.
