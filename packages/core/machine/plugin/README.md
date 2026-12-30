# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

| To trace                           | Start with                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| A plugin's declaration             | [Manifest](../../plugin/README.md) and [Library](../../../primitives/library/README.md)                                      |
| Dependencies and package managers  | [Order](internal/domain/order.ts), [methods](internal/domain/method.ts) and [providers](internal/domain/providers/)          |
| A plan and the digest the user saw | [Planning](internal/application/planning.ts) and [approval](internal/application/seen.ts)                                    |
| Files, blocks and records          | [Placement](internal/domain/placed.ts), [ownership](internal/application/owning.ts) and [records](internal/domain/record.ts) |
| An import draft                    | [Import](internal/application/importing.ts)                                                                                  |

## Owns

- The [calls](contract/plugins.ts) that list, show, plan, install, update, move,
  remove and import plugins on a machine.
- Combining packs and individual plugins, resolving their install methods and
  reporting what was already present.
- The parts of an install Spwn can identify and take back.

## Never

- Assumes that seeing an app on a machine proves Spwn put it there.
- Runs an install step after a supplied `--seen` digest fails the [plan check](internal/application/seen.ts).
- Treats an install record alone as permission to replace a file.
- Rewrites a plugin's Library declaration.

## How does an install become a plan?

1. Resolve the requested names and [packs](internal/application/packs.ts).
   Place a dependency before the plugins that require it, once even if several require it.
2. Choose a method for each item using the target and the file's policy.
   Read what the [manager already holds](internal/application/held.ts).
3. Collect the steps and pins. For APT, [the archive reader](internal/application/archive.ts)
   can refresh metadata in a temporary directory while planning. A plan can need a network.
4. Show the plan. [Install specs](specs/plugin/install/) and
   [consent specs](specs/plugin/consent/) cover the check before execution.

The [plugin inputs](internal/application/access.ts) separate looking at the inventory from
recording a change. The [plan](internal/application/plan.ts) names the choices and steps
that the preview, approval and execution share. Preparing an install or removal only needs
the record reader. The [runner](internal/application/running.ts) obtains authority for the
approved steps and hands each step [the approved operation](internal/application/execution.ts).
The [preview test](internal/application/__tests__/planning.test.ts) resolves a dependency
without a record writer and fails if a read asks for the administrator port.

A plan asks a machine each question once. The [readings](internal/application/reads.ts)
are shared by the keys of one Machinefile plan and end with it, so an apply reads again.
APT and Homebrew [answer several names](internal/application/foreseeing.ts) in one command.
Bun, uv, mise and the App Store answer one name each, up to four at a time.
On a guest that takes a second per command, about 250 of those tools in one
file pass the [90 seconds of a guest's plan](../../../../apps/engine/bounded.ts), and the
plan is refused with `engine.read-timeout`. Split the file, or plan it on a
faster connection.
The [budget specs](specs/plugin/budget/) limit the commands of a large plan.

The [test setup](__tests__/plugin/store.ts) can use in-memory
records and [model systems](__tests__/plugin/world.adapter.ts).
Those cases cannot prove that a live package manager or administrator
prompt will give the same answer.

A missing dependency or cycle in `requires` blocks the order before
installation. A [pack](internal/domain/pack.ts) is a flat list of
plugins with a summary. Settings or nested pack fields make it unfit.
An absent pack gives `plugins.no-pack`. A name in a pack can also
be a [manager item](internal/domain/item.ts), such as `cask:tailscale-app`.
In `plugins` you can write `{ cask: tailscale-app }`. This names one
package without a Library file. Supported item keys are `apt`, `brew`,
`bun`, `cask`, `mise` and `uv`.

### Which manager wins?

[Resolution](internal/domain/resolution.ts) uses the system and available
methods. An installed manager can beat an absent preferred one. A plan
may have to install a missing manager first. `via` allows no fallback.
`managers.prefer` and `managers.deny` apply to all the install keys the
manager covers, as do `--manager` and `--to`. For Homebrew, `brew` includes
formulae and casks. `cask` covers only casks.

A manager is absent only when the machine's shell [says so](internal/application/held.ts).
It then holds nothing. A manager that is there and cannot list what it holds
stops the read. If you delete a manager that Spwn installed by a script, the
next plan shows the steps that bring it back.

Direct plan, install, move and update read the [followed policy](internal/application/followed.ts)
and pins if available. A record, even an unfinished one, or a detected
installation can keep an item with its existing manager. A deny or a
different `via` can block work there with `plugins.held-forbidden`.
A forbidden move gives `plugins.manager-forbidden`. Changing a preference
does not move the item. Switching may require removal and a new apply.

`spwn plugins move` [installs the new copy first](internal/application/switching.ts).
It needs a record and a compatible target method that records package names.

1. Judge the removal. If the old manager would take another package with
   it, the move stops before anything runs.
2. Note the new copy on the old record, install and verify it, then record it.
   A failure here leaves the old copy recorded, and the answer names a new copy
   left beside it. The next move finds that copy again and says so. It is
   Spwn's while its receipt matches. Otherwise nobody knows who installed it,
   and a removal leaves it to you.
3. Check that the new copy still stands and the old one's receipt still
   matches, then remove the old copy. If you removed the new copy meanwhile,
   the old one stays with its record. If you removed the old one, the move is done.

A failure at step 3 leaves both copies and says so. The record then names
the new manager. Remove the old copy yourself with its manager. A copy
you installed again under the same name stays, and the answer names it.
A move has no typed confirmation.

A move of Node is refused with `plugins.node-too-old` when the copy it brings is
[older](internal/application/oldest.ts) than an installed plugin needs. The
answer names each plugin and its version, in the plan too, and nothing runs.

## What does a direct plugin plan cover?

`spwn plugins plan @spwn/git --on dev --json` returns a digest of the machine
name and the ordered steps, each as displayed and with the command it runs, as
a [Machinefile's plan](../machinefile/internal/application/shown.ts) does. On `spwn plugins install`, `--confirm @spwn/git`
gives consent by name. Add `--seen` with the digest to compare the new plan
before any install step runs. Without it, a confirmed install can run the
plan it computes now. The comparison includes the bytes of a script fetched from its address and excludes notices.

A [file installer](../../plugin/README.md#how-do-i-add-an-installer-file) shows
its path, the plugin sum and every line of the command. The reader checks all
declared scripts, including other platforms, before choosing a method. Each
must be nonblank UTF-8 text without NUL and at most 64 KiB. A bare local
plugin whose installer path also exists under the same name in the built-in
store is refused because the engine can return the built-in copy. Use a
distinct plugin name or a qualified shared source.

The plugin sum covers the raw manifest, placed files, MCP file and installer
files in declaration order. Changing a script, even its last newline, changes
that sum. When a script step displays the sum, the old `--seen` stops the
install. A manager step can omit the sum. For Git on Linux, editing the
unused macOS script can leave the APT plan and its digest unchanged.
Missing scripts block the plan. The prepared step passes the reviewed text
to `/bin/sh -c` without reopening the file. The script has unknown writes
and needs consent. The usual [file marks](#how-does-spwn-recognize-its-changes)
cover declared placements only. They cannot protect a file from arbitrary shell
commands. An inline `run` shows the plugin sum and its lines.

A plan for one machine stops at the first step that fails: a later step can need
it, and each was approved on what the ones before it leave. The failure ends with
`not tried:` and the plugins after it that no step was run for. A failed update
also says `updated before it:` and the plugins it had already moved.

When an installer fails, the answer ends with the last lines it wrote to standard
error, in text, under `cause` with `--json` and in the journal. They are screened,
cut to five lines and 600 characters, and control characters are escaped. The shell's own trace of the script is left out, with the values it carries,
also under a custom `PS4`. A line the script itself writes stays, even one that
starts with `+ `, and its last sentence comes before the output of its tools.
Its standard output is not shown.
Write the path and the next action there, for example "move it aside, then plan again".

Direct install and removal take the requested plugin name or names
again with `--confirm`. Bare `--yes` is insufficient. A direct update
asks for the plugin names, or the machine name if none are supplied.
An unnamed update can reach all eligible records. Check any manager
filter before approving.

**Trust the publisher of a script URL before confirming.** [Planning](internal/application/plugins.ts)
fetches the script without running it, shows its SHA-256 and covers its
bytes with the plan digest. An install with `--seen` refuses if the
address now serves other bytes. Without `--seen` a confirmed install
runs what the address serves then. A [direct update](internal/application/updating.ts)
fetches and trusts the script again. Inline scripts and local installer files have no such update step:
an update that names their plugin says so, with the plugin's own summary.
A manager you took off the machine by hand is left out of an update, which says
so: an apply brings it back.

When two plugins [give the same command](internal/application/rivals.ts), such
as `rg`, the plan names both. A terminal runs the one it finds first. Nothing is
refused.

An update, asked for or run at night, says when Node is [older](internal/application/oldest.ts)
than a plugin it moves needs. It still runs.
An update has no step for a package already at the version its manager gives.
With no name typed, it also leaves the plugins of a Bun, a uv, a mise or an App
Store that does not answer, and says so in one sentence. An apt or a Homebrew
that does not answer, or the address of a script, still stops it.

A confirmed install can [download](internal/application/fetching.ts) the
body while recomputing the plan, before checking `--seen` or asking for
admin rights. Only HTTPS addresses without credentials, whitespace or
control characters are accepted. Curl disables URL globbing and restricts
redirects to HTTPS. The target runs curl as the user. The text of a
script, fetched or written in its plugin, is [read on the standard
input](internal/domain/handed.ts) of `/bin/sh`, or of `/bin/bash` if the
plugin says so. The shell runs it once it came whole, and not at all
otherwise. It is written in no file. A script that reads its own input
finds it at its end. The reader rejects more than 128 KiB.

Every fetch has [a time limit and a size limit](internal/domain/bounded.ts),
and the refusal names the address with any secret in it withheld.

| What is fetched                   | Time       | Size    |
| --------------------------------- | ---------- | ------- |
| A script, in a plan or an install | 1 minute   | 128 KiB |
| The Python index, for uv          | 1 minute   | 64 MiB  |
| A skill's repository, by git      | 5 minutes  | 512 MiB |
| A macOS installer package         | 25 minutes | 4 GiB   |

A curl older than 8.4 checks the size only when the server declares it.
What a publisher's script or a package manager downloads follows its own limits.

A [Machinefile plan](internal/application/key.ts) can download a script
even during inspection. Its [digest](../machinefile/internal/application/planning.ts)
includes the text of a script. The schedule can approve a fresh plan
itself. The text of a script, a placed file, a block, a merge and an MCP
server travels on the input of its step, so no process list holds it.
Keep secrets out of them all the same: a plan shows what it writes. What
a script passes to its own programs is its own.

### What does the guard cover?

The [user-step check](internal/application/guarding.ts) in direct runs
looks for known privilege tools in the command words and in the text of
an inline script. It skips data: a placed file's text or a downloaded
script body. It
can refuse a known tool such as `sudo`, `su` or `osascript` before
execution. It cannot determine what arbitrary code will do.

On macOS a [non-admin script with unknown writes](internal/application/running.ts)
needs a [sandbox profile](../../engine/system/internal/application/root/steps.ts).
The profile restricts descendants too, including authorization requests,
Apple events and Launch Services, but still allows writes as the user. A file a script leaves behind can take effect at a later login. This
profile does not cover ordinary package manager steps or Linux guests.
For example, `launchctl` and `open` are restricted but a file under
`~/Library/LaunchAgents` can launch outside the sandbox on a later
login. A nested sandbox can fail. The profile uses the deprecated
`sandbox-exec` interface. Missing confinement blocks the guarded
macOS script. Treat a guest as the boundary. Its user may have
passwordless sudo even when a step carries no admin mark.

[Admin work](../../engine/system/README.md) asks for one authorization
per plan for the exact commands. A host needs a prompt program and
refuses unattended requests with consent withheld. Do not expect a
controlling terminal for an interactive password prompt.

### Can a probe skip an install?

An [`installed-if` check](internal/application/held.ts) can look for a command
or path, or for any one of several paths. [Validation](internal/domain/probes.ts) refuses `app.installed-if.script`.
A script installer nested under `app.install.script` can declare its own
`installed-if.script`. The reader ignores that check. With only that check and
no record the installer may run again.

A successful command lookup or `test -e` as the user can skip an
unrecorded install without starting a record. If the check fails and
there is no method for this system, planning can fail. A `begun`
script record can trigger a retry even if the script already left the
file the probe looks for.

A plugin that others require can say `why`. Its step repeats that sentence. Where
nothing it names can install it, as apt on a Linux that has none, the plan
refuses with `plugins.needed-by-hand` and the same sentence.

## Which package can a step request?

[Validation](internal/domain/places.ts) can refuse the manifest as
`plugins.unfit` before running it. A package name must identify one item.

- APT accepts lowercase letters, digits and `+.-`. Start with a letter
  or digit and end with one of those or `+`. No `.deb`, option, path,
  version, release, architecture suffix, task or trailing `-`.
- Homebrew accepts a cask token or short formula name with at most
  one `@version` suffix. No tap prefix, option, path, Ruby file or URL.
  Formula names use lowercase letters, digits, hyphens and plus signs.
- Bun accepts lowercase names or `@scope/name` without versions, tags,
  repository references or archive paths. uv takes one project name.
- A skill repository uses `owner/name`. Neither component can be `.`
  or `..`. Give the skill path from its repository without traversal.
- Git [fetches a skill](internal/domain/cloned.ts) without your Git configuration, since keys such as
  `core.fsmonitor` name programs it would run. Only `credential.*` and
  `http.*` are kept: a private source needs your credential helper, your
  proxy and your certificates. The Git that runs is the system's, never
  one from your home folder, and it finds no credential helper kept only there.
  On a Mac without Apple's developer tools, Spwn uses
  [Homebrew's Git](internal/domain/pathed.ts), or asks you to install the tools
  with `xcode-select --install`. It never opens their install window to find out. An `insteadOf` address is not followed.
  Those keys can hold an address with a token, so Git reads them from a file only
  you can read, gone with the fetch, also when you stop it. If the system kills
  the fetch, the next one removes what it left. None is a word of a command.
- Spwn takes back a skill only while it is [what it placed](internal/domain/kept.ts).
  The `.spwn-skill` file beside it holds a sum of its files, their names and
  what each may run. One you edited stays when its plugin is removed or drops it,
  no update writes over it, and the plan names the folder. One an older Spwn
  placed has no such sum: when its plugin goes it stays too, and the plan says
  Spwn cannot tell.
- An update of such a skill fetches the version it was placed from and compares
  the whole folder: untouched, it is replaced and its sum recorded. Changed, or
  with a version Git says is gone, it stays, the update says so and its mark
  keeps that, so later plans only name it. With no network, a refused sign-in or
  a fetch that took too long it stays too, and the next update tries again. To
  get the new version in any case, delete that folder, then update again.
  The plan says beforehand it is kept if you changed it. The Finder's `.DS_Store`
  is never a change. A `.spwn-skill` you emptied leaves its skill where it is, named.
- Codex and Gemini CLI read one folder of skills, `~/.agents/skills`. A
  [copy an older Spwn placed](internal/domain/older.ts) in `~/.codex/skills`
  or `~/.gemini/skills` is taken back once the new one stands and holds the
  very same files. One you changed or of another commit stays, also when the
  plugin is removed, and the plan says where. Before it takes one back, Spwn
  looks for links that end there: in `~/.claude/skills`, `~/.agents/skills`,
  `~/.codex/skills`, `~/.gemini/skills` and every `~/.config/*/skills`, as
  OpenCode has, at each entry and one level inside it. A link that ends there keeps the copy, and so
  does a folder or link it cannot read. It looks nowhere else: a link of yours
  from elsewhere, or deeper, will lead nowhere once the copy is gone.

Names alone cannot rule out manager syntax such as APT patterns.
[Exact checks](internal/application/exact.ts) ask the configured manager
as the user for the name and version. A missing or mismatched answer
can give `plugins.no-such-package`. A manager can change its answer
between checks. Trust the configured taps, registries and archives.
Another download at the same version can contain different bytes.

### When is a version checked?

A direct install or update normally rechecks exact answers before
starting its records or running package steps. APT can refresh lists
first as root. The Machinefile update runner can check the version
before refreshing. A move rechecks before it installs, while the old copy still stands.

If the same plan installs a non-APT manager, a [deferred step](internal/application/later.ts)
can show no version. The engine asks after the manager is installed.
A missing name stops execution there and earlier changes remain.
A deferred admin command whose arguments now include a version can
fail authorization because its approved words lacked that version.

- [APT](internal/domain/providers/apt.ts) uses `apt-cache show --no-all-versions`.
  Planning [refreshes](internal/application/archive.ts) lists of its own,
  about 60 MB in `~/.cache/spwn/apt` on the machine (`spwn-next` for the
  Next channel), and never touches the system's. It runs as the user all
  along, never as root. The folder is that user's alone (0700) and below
  their home once every link is followed, or the plan is refused. Installation asks for `name=version`. An install or
  update that needs another package removed is refused when its step
  runs. The answer names that package.

    A read ends after 15 seconds of download with `plugins.list-downloading`.
    The download goes on, 30 minutes at most, and the next plan joins it.

    A source that answers and is refused (its signature, its key, its dates,
    a 4xx) refuses the plan. One that does not answer, or answers 5xx, beside
    others that do is passed over, and a plan says the age of its list once
    it is over a day.
    A folder of packages with no Release is read too, whichever form its list
    has; it refuses the plan only when apt found none.

    A server apt waited for in vain is not asked again for an hour, so a dead
    one slows one plan and not each. One that refuses at once, or whose name
    is not found, is asked each time: apt then tries it again for some
    seconds. Each plan of that hour names it
    and says when it is asked again. So does the plan of a move.
    `spwn plugins update` and its plan ask it at once: one silent in the last
    ten minutes has [5 seconds](internal/application/silence.ts) for its first
    byte, then the usual limits, and is said silent if none came.
    A server that connects and never sends a byte is silent too.
    One that sent anything, even an error or too slowly, is asked each time.
    apt ignores a Release older than the one it holds: it
    keeps the newer list and says nothing, so the plan reads the newer.

- [Homebrew](internal/domain/providers/homebrew.ts) checks `brew info`.
  A formula must match the full name and report a stable version.
  An alias, old name or different full name can fail. Installation
  and upgrade recheck just before the step but do not pin the version
  passed to brew. A change after that check can go undetected.
  A cask recognized as a package installer is refused on This Mac
  with `plugins.climbs-on-host`. The guest path permits it.
- [Bun](internal/domain/providers/bun.ts) asks `bun pm view` and installs
  `name@version`. [uv](internal/domain/providers/uv.ts) looks up a
  normalized project name at PyPI and requests `name==version`.
  Existing globals from `bun pm ls -g` or `uv tool list` can skip the
  install. A failed list stops the plan. So does a tool uv keeps a folder of
  and does not list, as it does when the tool's own file is broken.
  An update of everything and `spwn plugins list` [set apart](internal/application/typed.ts)
  a plugin whose manager is absent or fails, name it, and go on with the others.
  uv is also found in `~/.local/bin`, where its installer puts it.

### Which other installers need attention?

- [mise](internal/domain/providers/mise.ts) resolves a pin with `mise latest`.
  A version must start with a digit. Aliases like `lts` and `latest` can
  give `plugins.version-alias`. Without a pin or preference mise ranks
  last. It uses `mise use --path` with `conf.d/spwn.toml` in the folder
  named by `mise doctor`. When mise cannot read a file of its own, nothing is
  planned, and the refusal repeats the file and the place mise names.
  A detected owner pin takes precedence and can leave only a notice.
  The check compares Spwn's pins with `mise ls --json` and can accept
  a longer version matching a prefix. The bundled Bun plugin has no
  mise method. Its commands are [linked](#where-does-a-terminal-find-a-command).
- [pkg](internal/domain/providers/package.ts) downloads a macOS installer
  over HTTPS into a temporary directory under `/private/tmp` and runs
  it as root. Review the URL and trust its publisher. The step does
  not pin the package bytes. The Homebrew bootstrap can write a root-owned
  `/var/tmp/.homebrew_pkg_user.plist` naming the target account. A file
  already there blocks it. Interrupted or failed cleanup can leave files.
- [mas](internal/domain/providers/mas.ts) takes a numeric App Store id
  on macOS, looks up the version with `mas info` and installs by id as
  root. It does not sign in or buy apps. An explicit signed-out answer
  from `mas account` stops the plan. No answer can defer failure to
  installation. An app `mas list` names is not planned again. If the list
  fails, the plan asks for the app and mas leaves a present one alone. Updates belong to the
  App Store. Neither the plugin updater nor a scheduled update moves it.

### Where does a terminal find a command?

Each command of a tool is [linked](internal/domain/providers/links.ts) in
`~/.local/bin` to mise's shim, so an update moves no link and a project's
own version is still honored. The link serves `spwn machines exec`, login shells
of bash and Spwn itself. Zsh reads that folder with the block `@spwn/zsh`
keeps in `~/.zprofile`. Plain `ssh machine command` reads no login file and
does not find it: use `spwn machines exec`.

A command Bun installed has [a small file](internal/domain/providers/bunlinks.ts)
there that runs it, since a program can lead a link it was started by
elsewhere. Bun itself has [a link](internal/domain/bunned.ts) to
`~/.bun/bin/bun` on Linux.

A name already in the folder stays its owner's, and the plan says so.
A removal takes back only what is still as Spwn placed it, and names
what it leaves. A tool
installed before these links gets them from the next apply by day, as one
step. Listings do not count that step, and a night leaves it.

On Linux `cargo` and `rustc` answer only once rustup has a toolchain.
Where none is chosen, `@spwn/rustup` [fetches the stable one](internal/domain/rusted.ts)
as a step of its plan, into a folder of its own. It joins your toolchains
only once its `cargo` and `rustc` have answered. Any choice already made is
left alone, `rustup default none` included. When it is one `cargo` cannot run,
the plan says so. It also says when it cannot tell your choice from a default
rustup refused. A removal takes back only the toolchain Spwn placed, while it is the only one and the
default. Any other stays and is named, as when you removed `rustup` by hand.

When the account's shell is zsh and its terminal does not look in
`~/.local/bin`, an install by mise or uv [says so](internal/application/terminal.ts)
in the plan and the answer, with the way out. An install by Bun says it of
`~/.bun/bin`. Spwn opens that shell once to ask, as a terminal would, so the
account's own zsh files run. The shell has no input and no terminal, and is
ended after 5 seconds with what it started. A program those files detach
into a session of its own stays, as it does when a terminal opens.

### Which apps does Spwn install and then leave to you?

An app of the App Store or of an installer package has no install record.
`spwn plugins list` [reads them from the Mac](internal/application/apart.ts) each
time: every app a plugin of the Library installs that way and that is there,
with its version, where it comes from, and how you update and remove it.
Nobody is named as the one who installed it. `spwn plugins update` and
`spwn plugins remove` of such an app run no step and say the same.

- The App Store's apps are the ones `mas list` answers.
- A package is named by `pkgutil --file-info`, asked of the path or command the
  plugin is seen by. The version is the one of that package: an app that updated
  itself since can be newer. When macOS names no package the origin is said not known.
- A list that was not read is never taken for an empty one. With no mas, or when
  either program fails, answers half or gives no answer in
  [5 seconds](internal/application/apart.ts), one line names the list and why, and
  `spwn plugins list` ends as it does otherwise. Both are asked at once. A Mac with no
  mas says so only when its Machinefile or an installed plugin asks for an app of
  the App Store.
- macOS has no removal of an installer package, and Spwn builds none.

## Who allows what an app needs?

A person, in System Settings. macOS lets no program allow an app, and
[tells an app about itself alone](https://developer.apple.com/documentation/applicationservices/1460720-axisprocesstrusted).
So Spwn never says that a permission is given or missing, and never opens the
database macOS keeps them in.

1. The plan says what the app needs, in plain words.
2. After the install, Spwn says what to turn on. When you answered its question at a
   terminal of the Mac it runs on, it also opens the first place.
3. `spwn plugins allow <plugin>` says it again, or another with `--permission`, and
   opens the place for a person at a terminal of that Mac.

Nothing opens for a script or an agent (no terminal, `--json`, or a word given by
`--confirm`), by a Machinefile's apply or by the night. The
[command line](../../../../apps/cli/application/command/attending.ts) alone says that a person is there.
Nothing opens in a guest nor on another Mac either: you get the words, and
the command to type at that screen.

The [lists](internal/domain/permitted.ts) are named as the macOS of that Mac names
them: Accessibility is Device Control and Data Access from 27.0, and System & App
Protection Override [from 27.3](https://developer.apple.com/documentation/macos-release-notes/macos-27_3-release-notes).
A Mac whose version was never read gets the page above the lists. macOS allows a
command through the app that runs it, so for one the app to turn on is the terminal that runs it.

## What does a record prove?

[Install records](internal/infrastructure/memory/installs.ts) in
`plugins.installs` survive normal reset. The engine looks up a plugin
by the machine's creation, so a display name change leaves its records
with that machine. A damaged record or an invalid package name in a
record can block work for the whole machine before authorization.

The [source sum](internal/application/source.ts) includes the raw plugin
file and the contents the Library reader loads for its files and MCP
servers. Even a change to an unused part of the file can matter.
An unavailable required file can make the plugin unfit.
A dependency that installs no app may have no install record to compare.
A later install reads its current declaration. Check separate file marks.

### What can survive a failed install?

After authorization the engine can write several `begun` records before
the package steps. A failed write can leave some in place. If the
[admin guard dies](specs/plugin/guards/) or guest admin work times out,
earlier work might still be running. Inspect the machine before retrying.
A script record names the URL or command. If the plugin names a removal
script with `removed-by: scripts/remove.sh`, the install records its words and
its rights. The removal shows that recorded script line by line and runs it,
even when the Library changed since or holds the plugin no more. The record goes
only after it succeeds. Only a plugin that ships inside Spwn may name one.

A removal asked with no name typed is refused with the
[one command](internal/application/removing.ts) that carries it out, its digest
and its name included.

A removal is refused while another installed plugin requires what it takes back.
Without a recorded script, what the install wrote stays, and the removal says
so. `spwn plugins remove <name> --plan` answers a digest when a script would
run: given back by `--seen`, that plan runs or the removal is refused.

### Why does an install refuse when the command is already there?

Because Spwn has no record of it, so it is yours: a file you put in
`~/.local/bin`, or a copy another tool installed. The refusal
[names the file](internal/application/occupied.ts) and changes nothing. Move it
away, then install again to have the copy Spwn installs. A plugin that only
requires the command uses yours.

A command another plugin of Spwn gives is no refusal: `@spwn/job-uv` gives `uv`,
so `spwn plugins install @spwn/uv` names `@spwn/job-uv`, installs nothing and
exits 0. Use the command as it is, and leave its file: moving it breaks the role.
If the install of that plugin did not finish, the refusal asks you to install
it again first.

A package that `apt-get remove` took off keeps its settings, and counts as not
installed. The next install of Spwn has its receipt.

### What does an install say of a missing browser?

A plugin can name what adds a browser under `needs`, as `@spwn/agent-browser`
does. Its install goes through on a machine with none, and its
[last line](internal/application/browsing.ts) gives the command that adds one.
It never installs a browser you did not ask for.

`spwn plugins list --on dev` shows records, a script by how many lines it has. A
plugin that installs no app has no record. The list and `spwn plugins show`
[read what it placed](internal/application/marked.ts) in the home: its files,
its skills, its MCP servers and the macOS defaults it wrote. One that only
offers settings or checks places nothing, so neither says it is installed.

A file, a block or a skill you deleted or changed by hand
[is said](internal/application/handmade.ts) in both, and on the plugin's
row of its Machinefile, with what brings the plugin's own back. A removal
leaves what you changed.

For APT and Homebrew,
`spwn plugins show` checks the current method against the machine. At
[settlement](internal/application/settling.ts) every required package
must be installed, including ones an earlier attempt reached. A version
alone can survive a partial install. An unreadable list stops the check.
Retrying an unchanged plugin repairs missing packages. Even an approved
Machinefile apply with no commands left verifies the requirements and
can finish a record. Previewing that apply leaves the record alone.

### What will removal leave?

For APT, Homebrew formulae, casks, uv tools, Bun packages and tools of mise, Spwn saves a [receipt](internal/application/receipts.ts)
when its own command reports installing a new package. A package already
present gets no receipt. An interrupted install or an unfamiliar manager
response can leave a working package without a receipt. A package that
one step brings as a dependency gets one if a later step of the same key
names it.

- APT uses the installed version and the inode and change time of
  dpkg's package file list. A new time zone or a reboot changes neither. Residual configuration can prevent a new
  claim after an interrupted removal.
- Homebrew uses the install time and the same file details from
  `INSTALL_RECEIPT.json` in the formula's keg or the cask's
  `.metadata` directory. Multiple kegs make the copy ambiguous.
- uv uses the version with the inode and change time of two files: uv's own
  `uv-receipt.toml` and the package's `RECORD`, and a sum of the names and
  versions of the packages beside it. A reinstall, an install with `--with` or
  a package you add, move or remove inside the tool each change one of them. The
  receipt is taken when the tool was absent just before the command and is
  there after it, never from uv's words. `uv tool upgrade` rewrites the first
  file even when no version moved: the tool is then left to you.
- Bun uses the version with the inode and change time of the package's folder,
  read only while Bun lists the package. Bun can remove or move your other
  global packages when its own `package.json` or lock is missing. When its
  list, file and lock [do not agree](internal/domain/providers/kept.ts), an
  update leaves the package, and an install is refused. A forced install of any
  global package writes every folder again: Spwn then leaves its own as changed.
- Bun links a package's commands over any link of their names. Spwn asks
  [which commands it brings](internal/application/beside.ts) first, and runs
  nothing when one is already there as something else, when Bun cannot write
  its folder of commands, or when a command has no file in `~/.local/bin` and
  none can be written there. The version you had stays and still runs.
- mise uses the version Spwn's own file of mise pins, with the inode and change
  time of that version's folder. An update removes the version it replaces only
  while mise says that no file it has read asks for it, and a removal names
  [that version alone](internal/domain/providers/mise.ts), so your other
  versions stay. mise keeps one that another of its files asks for, and the
  removal says so. mise does not know a project it never read or does not
  trust: a version only that project asks for goes, and mise installs it again.
  A version that was there before is used as it is, and never updated or
  removed: the plan, the install and its journal say so, with the command that
  gives it to Spwn, and no receipt is written. When its last plugin goes, the
  version stays and Spwn's own file of mise pins it no longer.
- A tool uv, Bun or mise already holds with no record is [left as it is](internal/application/sighted.ts).
  The plan, `spwn plugins list`, an update, a removal and the night say so, with the
  command to update it and the one to give it to Spwn. Nothing is recorded.
  Spwn never passes `--force` to uv: a command of that name already there refuses
  the install, which names it.
- A tool of uv, Bun or mise Spwn installed for one plugin is shared by the next plugin that
  names it, now or in a later apply: no step, and a record of its own. Only a
  copy that still matches its receipt is shared.
- Spwn checks each receipt again just before the removal command, and just
  before [each update command](internal/application/sharing.ts), by hand or by night.
  A missing, changed or unreadable receipt leaves the package in place. An
  update says so in one line and goes on with the others. To give a package to
  Spwn, remove it yourself, then apply. The command Spwn gives for that names
  [everything it takes away](internal/application/saying.ts), and Spwn gives none
  when the manager cannot say.
  The answer names it and explains why. If a copy changes after approval,
  the command stops, including other packages in the same APT command.
  Avoid running another installer at the same time. The check and the
  manager command are separate operations. So are an install and the
  reading of its receipt.
- A record from before receipts says that Spwn installed a package, and cannot
  say that the copy there now is that one. An update leaves it. The next apply
  by day shows [one step](internal/application/confirming.ts) that names every
  such package with its version. Your yes gives each a receipt for updates
  alone: Spwn never removes a copy that was only confirmed. A night, or a plan
  you did not see, confirms nothing. `spwn plugins install` asks the same when given
  the digest of its plan.
- If you remove a plugin while another still needs its package, the plugin
  leaves the list at once and its [receipt passes on](internal/application/inheriting.ts)
  to the other plugin. Removing that one last removes the package. The
  receipt still has to match the copy on the machine. An update asked by
  the plugin without the receipt [renews it where it is](internal/application/sharing.ts).
- A package that was there when the plugin was installed stays, and Spwn says
  that it does not know who installed it.
  A copy an unfinished move may have installed is said to be of unknown
  origin, unless its receipt still matches.
- The programs of Spwn's own scripts, and the ones that read apt, come from [fixed folders](internal/domain/pathed.ts),
  the system's first, so a `git` or `curl` you keep in your home never
  replaces the system's. The scripts that write macOS defaults and restart the
  Dock use the system's too. Your managers and the scripts of plugins still
  use your `PATH`.
- What Spwn reads of a manager is asked in [one language](internal/domain/spoken.ts),
  whatever the machine speaks. A read runs with `LC_ALL=C`. An install sets
  `LANGUAGE=C` alone, because the package's own scripts run under it and
  choose the encoding and sort order of a new database from the locale, even
  on a machine that sets `LC_ALL` and nothing else. Scripts,
  removals and list refreshes keep the machine's language. macOS may word an
  App Store refusal itself, so a Mac in another language can report it as a
  failed step.
- While another program holds dpkg's lock, the step fails. Plan again once it ends.
- An update that fails after APT unpacked the new version leaves the old
  receipt, which no longer matches. The package is then left to you.
- A manager can replace more than the package a command names, such as a
  library it needs. Spwn asks the manager for a
  [dry run](internal/application/alongside.ts), once for all the installs of a
  run and before each update, and reads the receipts of what would move just
  before the command. It renews those the manager then says it brought. A copy Spwn
  did not install can be replaced this way too. An update names it with both
  versions, in the plan of `spwn machinefile update` before your yes and in the
  answer of `spwn plugins update`. The plan of an install does not name it.
- A Spwn update renews a matching receipt. An outside upgrade, a reinstall
  of the same version or leftovers from an interrupted removal can leave
  packages for you to review. An older record with only an `added` list
  grants no permission to remove anything. The plan says so, and the removal
  gives the command
  you can run yourself, such as `sudo apt-get remove jq`,
  `brew uninstall --formula jq` or `brew uninstall --cask zed`.
- [Simulation](internal/application/simulated.ts) can refuse an APT removal
  that names extra packages. It runs while planning and again just before
  the command. Extra packages [go with it](internal/domain/brought.ts) when
  APT marks each automatic and its history says the plugin's own install
  brought them. The plan then names each. Removing one formula asks `brew uses --installed`
  first. A listed dependent blocks it. A build-only dependency can escape
  this check and the uninstall can still fail.
- Homebrew install, upgrade and removal steps set `HOMEBREW_NO_AUTO_UPDATE=1`
  and `HOMEBREW_NO_AUTOREMOVE=1`. The record names requested items.
  Dependencies installed by Homebrew or APT can remain.
- pkg and mas [keep no package install record](internal/domain/steps.ts).
  A record-based removal, update or check for outdated software can miss
  those installs. Review [file marks](specs/plugin/files/) separately.

## What changes with a Machinefile?

The `packs` key waits for `plugins`. Together they plan a union.
A [build](../image/composition.ts) uses `vm.image.bake` through the plugins
key. Merely listing a pack for apply does not bake its plugins.

- A plugin's `title`, its comments, each `summary` and the `fix` of a check
  run nothing, so a change of those alone installs nothing again and keeps
  no night. A record an earlier engine made takes any byte as a change until
  the next install.
- A changed source blocks a direct update that names the plugin, and an install
  that reaches it without its name. An update of everything leaves it, says so
  and moves the others. Review it and name it again for a direct
  install. A changed method can require resolving the old installation
  first. A [prepared key](internal/application/key.ts) can mark changed
  steps with the new sum. Approving the current plan with `--seen` and
  `--yes` can authorize them. Consent from an agent counts the same.
- The [scheduled run](../machinefile/README.md#what-can-run-without-you)
  withholds consent. A changed plugin can block its key with
  `plugins.source-changed` while independent keys run.
  [Plugin updates](internal/application/moving.ts) depend on the followed
  file, completed records and a declared `plugins` key. For APT they ask whether the archive's version [orders after](internal/domain/ordering.ts) the recorded one, as dpkg does. Homebrew's differing version counts as newer. An unknown version never does.
  Changed or forbidden installs can be skipped with notices. At night
  a script update and a plugin update with any admin step are left out.
- The [record of each key](internal/application/packs.ts) keeps a plugin
  whose line left the file until an apply with `--remove` takes it back.
  Until then a plan says in one line that it stays installed, with the
  command that shows its removal. It is no need, and the night neither
  says it nor removes anything.
- With `--remove` the keys preserve packages required by incoming
  plugins and packs, including their dependencies. A shared record can leave removal to
  `plugins`. Dropping a plugin does not automatically remove everything
  it required. The package rules above still apply.

## Where can plugin files land?

[Placement rules](internal/domain/landed.ts) require relative sources
inside the plugin's folder. No empty, `.` or `..` segment. A plugin
cannot repeat a destination even with different case. File contents
must be UTF-8 without NUL and at most 64 KiB.

- A whole file uses `to` under `~/`. Avoid control characters including
  DEL, C1 and Unicode line and paragraph separators, glob characters
  and leading or trailing whitespace in any segment. Internal spaces
  are allowed. The default mode is `0644`. Other accounts with directory
  access may be able to read it.
- Reserved targets include `~/.spwn` and Spwn's own directories under
  `~/.config`, `~/.local/state` and `~/.local/share`. Whole files cannot
  target `~/.ssh`, the listed shell startup and logout files, `~/.inputrc`,
  `~/Library/LaunchAgents`, `~/Library/LaunchDaemons` or a directory
  called `bin`. Other applications can still load placed files as code.
- `include-in` accepts only `~/.zshrc`, `~/.zprofile`, `~/.gitconfig`
  or `~/.ssh/config`. Source segments use ASCII letters, digits, dot,
  underscore and dash. The included file uses `0600` and lives under
  the channel's `included/<plugin>/<from>` in its configuration folder.
- `merge-into` accepts only `~/.claude/settings.json`. The
  [merge](internal/application/joining.ts) gives existing entries priority.
  It can skip work without a usable JSON object or jq. Writing with jq
  can change the formatting of the whole file.

### Can a preview expose file contents?

Yes. Planning can read the home and follow a link at this stage.
A whole-file preview can show the path, line count, mode, SHA-256 and
[changed lines](internal/domain/lined.ts). It omits matching lines.
After removing a common prefix and suffix, over four million line pairs
makes it show the rest as all deletions then additions. The step carries
the new text as data. A failure may show only the first line of the step.
Keep private contents out of shared transcripts.

The [writer](internal/domain/placed.ts) checks for links in the destination
and parents, checks the expected absence or digest, then stages beside
the file and renames. A concurrent change can occur between checks and
use. It writes the mark afterward, so interruption can leave an unmarked
file. A missing file can be recreated. A directory, an unmarked file or
one edited since placement can be left alone with a notice.

### How does Spwn recognize its changes?

[Marks](internal/domain/filed.ts) live under `placed` in the channel's
configuration directory. A hashed name identifies the target. Marks
can hold the plugin, its source sum, a digest of what was written and
the path. They live on the machine, separate from the engine's install
records. A changed source can require manual consent for all planned
file changes, including new files.

An include uses a marked block with a guarded shell load, a Git include
or an SSH Include. SSH puts it first to keep it outside any Host section.
Other new blocks go last. The preview shows the block. The writer checks
the existing block and compares surrounding bytes before replacement.
An edited or unmarked block, unmatched markers, or a block removed while
its mark remains can prevent a rewrite. Removal checks the saved lines.
It removes an added newline only at the end with the preceding bytes
still matching the saved sum.

An [install plan](internal/application/giving.ts) reads placement marks
when at least one requested or required manifest has files or defaults.
Otherwise a dropped file can stay behind. Taking a plugin back also
checks marks. Missing marks, edits or a failed cleanup can leave data.
Removing a changed file's mark can leave the file under your control.

### Can a default restart an app?

Yes. A [macOS default](internal/application/defaulting.ts) is a user
preference. Unsupported types, another plugin's claim or an edit after
Spwn wrote it can leave it untouched. A mark can hold the earlier value.
Taking it back can restore that value or delete the key if absent before,
provided the current value still matches. Both writing and taking back
can request a restart of Control Center, Dock, Finder or SystemUIServer.
A restart that needs daytime consent can give `plugins.source-changed`
at night.

## What does import write?

`spwn plugins import ~/spwn-import --on dev` asks the available managers with
a supported listing and compares their answers to the Library. It runs no
install steps and changes no install records. The engine writes `machinefile.yaml`
and `to-sort.yaml` for review **under its own account's home**, even when reading
a guest. Use a clean path below that home. The adapter checks the
location before querying the machine. An existing draft blocks the
write. Files are created in sequence at `0600`. If the second fails, the first is taken back unless you changed it, so the same import can run again. A run cut short between the two can still leave the first.

The [importer](internal/application/importing.ts) asks as the user.
It skips managers it cannot detect. A failed listing after detection
can give `plugins.dump-unread`. It uses Homebrew bundle output, manual
APT packages and available Bun, uv, mise and mas listings. It reads
neither install records nor the history of why a package was installed.

[Matching](internal/domain/drafted.ts) needs all the names for one method
on this system. For identical claims under the same manager, the first
plugin by name wins. Internal and manager plugins are omitted from the
main draft. Check unmatched items in `to-sort.yaml`. Some managers,
including mas, have no manager-item syntax for a Machinefile.
See [import cases](specs/plugin/imported/) and [consent cases](specs/plugin/consent/).
