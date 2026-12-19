# git

`git config` of the global file and of a file of its own, as far as a case has said, and the copies of a shared source as the engine's git runs them; it reads the keys of the global file and of each file it includes.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- <address> <into>`: attested on ubuntu-24.04, attested on macos
- `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C <copy> fetch --quiet --no-tags -- <address> HEAD`: attested on ubuntu-24.04, attested on macos
- `git init --quiet <folder>`: attested on ubuntu-24.04, attested on macos
- `git config --global --get <key>`: attested on ubuntu-24.04, attested on macos
- `git config --global --list`: attested on ubuntu-24.04, attested on macos
- `git config --global --includes --list`: attested on ubuntu-24.04, attested on macos
- `git config --global --unset-all <key>`: attested on ubuntu-24.04, attested on macos
- `git config --global --fixed-value --unset-all <key> <value>`: attested on ubuntu-24.04, attested on macos
- `git config --global --add <key> <value>`: attested on ubuntu-24.04, attested on macos
- `git config --global --fixed-value --replace-all <key> <value> <pattern>`: attested on ubuntu-24.04, attested on macos
- `git config --global <key> <value>`: attested on ubuntu-24.04, attested on macos
- `git config --file <path> <key> <value>`: attested on ubuntu-24.04, attested on macos

## Cases

### add-into-its-section

a key added lands in the last section of its name, ahead of the sections after it

Case file: `programs/git/cases/add-into-its-section.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/included/`, which lays `.gitconfig` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global --add include.path .config/git/spwn-signing`, which answers exit 0.

Run 2: `git config --global --list`, which answers exit 0.

Standard output:

```text
include.path=.gitconfig.local
include.path=.config/git/spwn-signing
gpg.format=openpgp
commit.gpgsign=false
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### clone-onto-a-held-folder

a clone into a folder that holds a repository is refused before any address is reached

Case file: `programs/git/cases/clone-onto-a-held-folder.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git init --quiet copy`, which answers exit 0.

Run 2: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- https://github.com/acme/tools.git copy`, which answers exit 128.

Standard error:

```text
fatal: destination path 'copy' already exists and is not an empty directory.
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### clone-over-ext

a clone over a transport run as a program is refused when only https and ssh are allowed

Case file: `programs/git/cases/clone-over-ext.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- ext::true copy`, which answers exit 128.

Standard error:

```text
fatal: transport 'ext' not allowed
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### clone-over-file

a clone of a local file is refused when only https and ssh are allowed

Case file: `programs/git/cases/clone-over-file.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always clone --quiet --no-checkout --no-tags -- file:///srv/tools.git copy`, which answers exit 128.

Standard error:

```text
fatal: transport 'file' not allowed
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### fetch-outside-a-copy

a fetch into a copy that is not there is refused before any address is reached

Case file: `programs/git/cases/fetch-outside-a-copy.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C copy fetch --quiet --no-tags -- https://github.com/acme/tools.git HEAD`, which answers exit 128.

Standard error:

```text
fatal: cannot change to 'copy': No such file or directory
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### fetch-over-ext

a fetch over a transport run as a program is refused when only https and ssh are allowed

Case file: `programs/git/cases/fetch-over-ext.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git init --quiet copy`, which answers exit 0.

Run 2: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C copy fetch --quiet --no-tags -- ext::true HEAD`, which answers exit 128.

Standard error:

```text
fatal: transport 'ext' not allowed
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### fetch-over-file

a fetch from a local file is refused when only https and ssh are allowed

Case file: `programs/git/cases/fetch-over-file.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git init --quiet copy`, which answers exit 0.

Run 2: `git -c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always -C copy fetch --quiet --no-tags -- file:///srv/tools.git HEAD`, which answers exit 128.

Standard error:

```text
fatal: transport 'file' not allowed
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### file-without-folder

a key set in a file whose folder is not there is refused, and nothing is written

Case file: `programs/git/cases/file-without-folder.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --file .config/git/spwn-signing commit.gpgsign true`, which answers exit 255.

Standard error:

```text
error: could not lock config file .config/git/spwn-signing: No such file or directory
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### include-from-home

a path an include names from the home is read from the home, wherever the file that names it is

Case file: `programs/git/cases/include-from-home.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/signed/`, which lays `.config/git/ignore`, `.gitconfig` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --file .config/git/spwn-signing commit.gpgsign false`, which answers exit 0.

Run 2: `git config --global --add include.path ~/.config/git/spwn-signing`, which answers exit 0.

Run 3: `git config --global --includes --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
commit.gpgsign=true
include.path=~/.config/git/spwn-signing
commit.gpgsign=false
```

Run 4: `git config --global --fixed-value --unset-all include.path ~/.config/git/spwn-signing`, which answers exit 0.

Run 5: `git config --global --includes --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
commit.gpgsign=true
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### include-if

a key of a new subsection opens its section at the end, which leaves with its last key

Case file: `programs/git/cases/include-if.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/included/`, which lays `.gitconfig` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global --add includeIf.gitdir:/.path .config/git/spwn-signing`, which answers exit 0.

Run 2: `git config --global --list`, which answers exit 0.

Standard output:

```text
include.path=.gitconfig.local
gpg.format=openpgp
commit.gpgsign=false
includeif.gitdir:/.path=.config/git/spwn-signing
```

Run 3: `git config --global --fixed-value --unset-all includeIf.gitdir:/.path .config/git/spwn-signing`, which answers exit 0.

Run 4: `git config --global --list`, which answers exit 0.

Standard output:

```text
include.path=.gitconfig.local
gpg.format=openpgp
commit.gpgsign=false
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### include

a key of a file of its own is read through an include, and leaves with it

Case file: `programs/git/cases/include.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/signed/`, which lays `.config/git/ignore`, `.gitconfig` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --file .config/git/spwn-signing commit.gpgsign false`, which answers exit 0.

Run 2: `git config --global --add include.path .config/git/spwn-signing`, which answers exit 0.

Run 3: `git config --global --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
commit.gpgsign=true
include.path=.config/git/spwn-signing
```

Run 4: `git config --global --includes --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
commit.gpgsign=true
include.path=.config/git/spwn-signing
commit.gpgsign=false
```

Run 5: `git config --global --fixed-value --unset-all include.path .config/git/spwn-signing`, which answers exit 0.

Run 6: `git config --global --includes --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
commit.gpgsign=true
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### replace-all

a reset moves the identity after the user's paths in order and cleans up old duplicates

Case file: `programs/git/cases/replace-all.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global --fixed-value --replace-all includeIf.gitdir:/.path ~/.config/git/spwn-identity ~/.config/git/spwn-identity`, which answers exit 0.

Run 2: `git config --global --fixed-value --unset-all includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 3: `git config --global --add includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 4: `git config --global --add includeIf.gitdir:/.path ~/other`, which answers exit 0.

Run 5: `git config --global --add includeIf.gitdir:/.path ~/later`, which answers exit 0.

Run 6: `git config --global --fixed-value --replace-all includeIf.gitdir:/.path ~/.config/git/spwn-identity ~/.config/git/spwn-identity`, which answers exit 0.

Run 7: `git config --global --fixed-value --unset-all includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 8: `git config --global --add includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 9: `git config --global --list`, which answers exit 0.

Standard output:

```text
includeif.gitdir:/.path=~/other
includeif.gitdir:/.path=~/later
includeif.gitdir:/.path=~/.config/git/spwn-identity
```

Run 10: `git config --global --add includeIf.gitdir:/.path ~/between`, which answers exit 0.

Run 11: `git config --global --add includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 12: `git config --global --fixed-value --replace-all includeIf.gitdir:/.path ~/.config/git/spwn-identity ~/.config/git/spwn-identity`, which answers exit 0.

Run 13: `git config --global --list`, which answers exit 0.

Standard output:

```text
includeif.gitdir:/.path=~/other
includeif.gitdir:/.path=~/later
includeif.gitdir:/.path=~/between
includeif.gitdir:/.path=~/.config/git/spwn-identity
```

Run 14: `git config --global --fixed-value --unset-all includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 15: `git config --global --add includeIf.gitdir:/.path ~/.config/git/spwn-identity`, which answers exit 0.

Run 16: `git config --global --list`, which answers exit 0.

Standard output:

```text
includeif.gitdir:/.path=~/other
includeif.gitdir:/.path=~/later
includeif.gitdir:/.path=~/between
includeif.gitdir:/.path=~/.config/git/spwn-identity
```

Status:

- ubuntu-24.04: attested by runner `88921332` on Ubuntu 24.04.5 LTS, at 2026-12-16T06:30:15Z
- macos: attested by runner `88921332` on macOS 26.6.2, at 2026-12-16T06:30:11Z

### set-replaces

a key set again holds its new value, and the other keys of its file stay

Case file: `programs/git/cases/set-replaces.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/signed/`, which lays `.config/git/ignore`, `.gitconfig` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global commit.gpgsign false`, which answers exit 0.

Run 2: `git config --global --get commit.gpgsign`, which answers exit 0.

Standard output:

```text
false
```

Run 3: `git config --global --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
commit.gpgsign=false
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### set-sectionless

a key set with no section is refused, and nothing is written

Case file: `programs/git/cases/set-sectionless.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global pager less`, which answers exit 2.

Standard error:

```text
error: key does not contain a section: pager
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### set-then-get

a key set in the global configuration of a fresh machine is read back

Case file: `programs/git/cases/set-then-get.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global commit.gpgsign true`, which answers exit 0.

Run 2: `git config --global --get commit.gpgsign`, which answers exit 0.

Standard output:

```text
true
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z

### unset-all

a key unset leaves the global configuration, and the other keys of its file stay

Case file: `programs/git/cases/unset-all.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/signed/`, which lays `.config/git/ignore`, `.gitconfig` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `git config --global --unset-all commit.gpgsign`, which answers exit 0.

Run 2: `git config --global --list`, which answers exit 0.

Standard output:

```text
gpg.format=ssh
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, git version 2.43.0, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, git version 2.50.1 (Apple Git-155), at 2026-12-02T10:31:09Z
