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

The [test setup](specs/plugin/__setup__/store.ts) can use in-memory
records and [model systems](specs/plugin/__setup__/world.adapter.ts).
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

Direct plan, install, move and update read the [followed policy](internal/application/followed.ts)
and pins if available. A record, even an unfinished one, or a detected
installation can keep an item with its existing manager. A deny or a
different `via` can block work there with `plugins.held-forbidden`.
A forbidden move gives `plugins.manager-forbidden`. Changing a preference
does not move the item. Switching may require removal and a new apply.

**`plugins move` can remove the old copy before installation fails.**
Despite the help text, the [operation](internal/application/plugins.ts)
calls remove first. It needs a record and a compatible target method
that records package names. It has no typed confirmation or automatic
rollback. Check both managers after a failure.

## What does a direct plugin plan cover?

`spwn plugins plan @spwn/git --on dev --json` returns a digest of the machine
name and the ordered steps as displayed. On `plugins install`, `--confirm @spwn/git`
gives consent by name. Add `--seen` with the digest to compare the new plan
before any install step runs. Without it, a confirmed install can run the
plan it computes now. The comparison covers neither the notices nor everything
a step will read. For example, the description of an inline script
can name the plugin without showing the shell text.

Direct install and removal take the requested plugin name or names
again with `--confirm`. Bare `--yes` is insufficient. A direct update
asks for the plugin names, or the machine name if none are supplied.
An unnamed update can reach all eligible records. Check any manager
filter before approving.

**Trust the publisher of a script URL before confirming.** [Planning](internal/application/plugins.ts)
shows the URL and the plugin sum without fetching the script. The source check
covers the plugin file and files it references in the store. It does not cover
the response from the URL. An install can run different bytes at the same
address under the same digest. A [direct update](internal/application/updating.ts)
fetches and trusts the script again. An inline script has no such update step.

A confirmed install can [download](internal/application/fetching.ts) the
body while recomputing the plan, before checking `--seen` or asking for
admin rights. Only HTTPS addresses without credentials, whitespace or
control characters are accepted. Curl disables URL globbing and restricts
redirects to HTTPS. The target runs curl as the user. The returned text
travels as one `-c` argument to `/bin/sh`, or `/bin/bash` if specified for
a download. There is no intervening script file or pipe. The reader
rejects more than 128 KiB. System argument limits can be smaller.

A [Machinefile plan](internal/application/key.ts) can download a script
even during inspection. Its [digest](../machinefile/internal/application/planning.ts)
includes the argument list, including any body present. The schedule can
approve a fresh plan itself. Keep secrets out of URLs and scripts. They
can appear in plans, process arguments and records.

### What does the guard cover?

The [user-step check](internal/application/guarding.ts) in direct runs
looks for known privilege tools in the command words. It skips a final
data argument such as a file's text or a downloaded script body. It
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
or path. [Validation](internal/domain/probes.ts) refuses `app.installed-if.script`.
A script installer nested under `app.install.script` can declare its own
`installed-if.script`. The reader ignores that check. With only that check and
no record the installer may run again.

A successful command lookup or `test -e` as the user can skip an
unrecorded install without starting a record. If the check fails and
there is no method for this system, planning can fail. A `begun`
script record can trigger a retry even if the script already left the
file the probe looks for.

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
before refreshing. A move can fail its recheck after removal.

If the same plan installs a non-APT manager, a [deferred step](internal/application/later.ts)
can show no version. The engine asks after the manager is installed.
A missing name stops execution there and earlier changes remain.
A deferred admin command whose arguments now include a version can
fail authorization because its approved words lacked that version.

- [APT](internal/domain/providers/apt.ts) uses `apt-cache show --no-all-versions`.
  Planning can run `apt-get update` as the user with temporary lists
  and cache. Cleanup can fail. Installation asks for `name=version`.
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
  install. A failed list can count as empty.

### Which other installers need attention?

- [mise](internal/domain/providers/mise.ts) resolves a pin with `mise latest`.
  A version must start with a digit. Aliases like `lts` and `latest` can
  give `plugins.version-alias`. Without a pin or preference mise ranks
  last. It uses `mise use --path` with `conf.d/spwn.toml` in the folder
  named by `mise doctor`. A missing folder answer can block installation.
  A detected owner pin takes precedence and can leave only a notice.
  The check compares Spwn's pins with `mise ls --json` and can accept
  a longer version matching a prefix. The bundled Bun plugin has no
  mise method. Spwn's search path does not include mise shims.
- [pkg](internal/domain/providers/pkg.ts) downloads a macOS installer
  over HTTPS into a temporary directory under `/private/tmp` and runs
  it as root. Review the URL and trust its publisher. The step does
  not pin the package bytes. The Homebrew bootstrap can write a root-owned
  `/var/tmp/.homebrew_pkg_user.plist` naming the target account. A file
  already there blocks it. Interrupted or failed cleanup can leave files.
- [mas](internal/domain/providers/mas.ts) takes a numeric App Store id
  on macOS, looks up the version with `mas info` and installs by id as
  root. It does not sign in or buy apps. An explicit signed-out answer
  from `mas account` stops the plan. No answer can defer failure to
  installation. `mas list` can detect the app. Updates belong to the
  App Store. Neither the plugin updater nor a scheduled update moves it.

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

APT packages, Homebrew formulae and casks use the same
[ownership rules](internal/domain/record.ts) for direct installs,
repairs, moves, removals and the Machinefile key. Each name belongs
to one machine, plugin and manager.

- `names` keeps the history. A name already known to the manager,
  even as unpacked files or residual configuration, stays protected.
  Repairing it cannot turn it into Spwn's addition.
- `pending` lists names whose ownership is unresolved. Before the
  command, a candidate is pending alone. After a lost removal or a
  killed guard, pending also suspends the right to remove a recorded
  addition. A later sighting cannot prove who installed it. Earlier
  records omit this optional list. Read them with an empty list and
  preserve their recorded additions.
- `added` tracks packages Spwn started from confirmed absence. Keeping
  that origin through an interrupted removal allows a repair to restore
  the package without losing track of who brought it.
- The current method supplies the full list of requirements on every
  attempt, including a move's destination. Only these names determine
  completion. APT must report `install ok installed` for each one.
  Homebrew must list each name in the right inventory.
- Removal needs a recorded addition with no pending uncertainty, a
  live package beyond residual configuration and no other record
  or incoming plugin that still needs that name.

| Event                                                        | Decision                                                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Missing Homebrew executable                                  | Allow a plan to bring the manager. Read its inventory after bootstrap.                                                                     |
| Unreadable inventory, ambiguous APT status or failed listing | Stop. Never infer absence or choose another manager from that answer.                                                                      |
| Plan or repair                                               | Check the current requirements even for a settled record. Retry missing work and retain previous ownership.                                |
| After authorization                                          | Validate the plan again. Stage begun records with new candidates pending. A write failure stops the plan before any package command.       |
| Just before each install, including the first                | After version checks and record writes, confirm absence again for a candidate. If it appeared, stop without claiming it.                   |
| Command starts                                               | Only that package can become an addition. A first unpack counts even when configuration fails.                                             |
| Failed command with a complete package                       | Keep the name protected. An already installed answer cannot prove who supplied it.                                                         |
| No command started for a candidate                           | Drop that candidate, keeping earlier ownership. Never use a later sighting to claim it.                                                    |
| Guard killed or final inventory unreadable                   | Keep evidence of started work and leave the install begun. Report failure.                                                                 |
| Publication cannot be resolved                               | Preserve the pending record. Refuse removal of an unresolved package.                                                                      |
| Final inventory readable                                     | Clear `begun` only if all current requirements are complete. Missing work fails even after a successful command.                           |
| Before removal                                               | Suspend the selected rights on the shelf first. A failed deletion cannot expose a later replacement under the same name.                   |
| Removal interrupted                                          | Keep the origin of remaining packages, including residual configuration while repair is possible. Never certify an install during removal. |
| Removal outcome unreadable                                   | Keep the history. Suspend removal rights for the attempted names until absence can be verified.                                            |
| Removal finished                                             | Release the record when no addition remains to take back.                                                                                  |

[Settlement](internal/application/settling.ts) keeps versions requested
by successful steps for installed names. It cannot verify the installed
bytes. A manager command and the inventory read immediately before it
are separate operations. Replacing a package under the same name
between observations can be invisible to the manager. Avoid concurrent
package changes during a run.

A script record names the URL or command and has no added packages.
It can stay begun on failure. A successful removal can forget it
without reversing the script's writes.

`spwn plugins list --on dev` shows install records. `plugins show` does
not count a begun record as installed. If the [admin guard dies](specs/plugin/guards/)
or guest admin work times out, later steps can stop while earlier work
keeps running. Ordinary settlement is skipped. The pending names stay
protected until the manager can confirm absence. Recording the steps
that started can itself fail. Returning rights can fail too, sometimes
behind an earlier error. Inspect the machine before retrying. An
install can repeat steps.

### What will removal leave?

- [Removal](specs/plugin/install/) considers names marked as added, still
  detected and unclaimed by another remaining record. The [initial check](internal/application/held.ts)
  excludes packages already present. A failed inventory stops removal.
- [Simulation](internal/application/simulated.ts) can refuse an APT removal
  that names extra packages. Removing one formula asks `brew uses --installed`
  first. A listed dependent blocks it. A build-only dependency can escape
  this check and the uninstall can still fail.
- Homebrew install, upgrade and removal steps set `HOMEBREW_NO_AUTO_UPDATE=1`
  and `HOMEBREW_NO_AUTOREMOVE=1`. The record names requested items.
  Dependencies installed by Homebrew or APT can remain.
- Bun, uv, mise, pkg and mas [keep no package install record](internal/domain/steps.ts).
  A record-based removal, update or check for outdated software can miss
  those installs. Review [file marks](specs/plugin/files/) separately.

## What changes with a Machinefile?

The `packs` key waits for `plugins`. Together they plan a union.
A [build](../image/composition.ts) uses `vm.image.bake` through the plugins
key. Merely listing a pack for apply does not bake its plugins.

- A changed source can block a direct update or an install that didn't
  explicitly name the plugin. Review it and name it again for a direct
  install. A changed method can require resolving the old installation
  first. A [prepared key](internal/application/key.ts) can mark changed
  steps with the new sum. Approving the current plan with `--seen` and
  `--yes` can authorize them. Consent from an agent counts the same.
- The [scheduled run](../machinefile/README.md#what-can-run-without-you)
  withholds consent. A changed plugin can block its key with
  `plugins.source-changed` while independent keys run.
  [Plugin updates](internal/application/moving.ts) depend on the followed
  file, completed records and a declared `plugins` key. For exact steps
  they compare available and recorded versions for inequality.
  Changed or forbidden installs can be skipped with notices. At night
  a script update and a plugin update with any admin step are left out.
- The [pack record](internal/application/packs.ts) can retain dropped
  plugin names across ordinary applies until removal is requested.
  A plugin already installed by a pack may leave no `plugins` record
  if that key had no steps. Removal can then depend on the pack record.
  Check both records before editing the file.
- With `--remove` the keys try to preserve plugins still wanted under
  either key or required by them. A shared record can leave removal to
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
write. Files are created in sequence at `0600`. If the second fails,
the first can remain and block a retry.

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
