import { writesUnknown } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import type { Pkg } from '../../../../../plugin/manifest.ts';
import type { Provider } from '../../../contract/provider.ts';

// invariant: an installer package is fetched, checked and installed in one admin step, so no other account of the
// machine can swap its bytes between the check and the install: fetched over https alone into a folder of its own,
// its SHA-256 sum read by macOS's own `shasum` and held to the sum its plugin pins, and only then handed to macOS's
// `installer`; bytes of any other sum are removed with the folder and nothing is installed. Every program is named
// from the root, so none found earlier on a PATH runs in its place (plan amendment 204); the address and the sum are
// handed as words of their own, never read by the shell.
const installing = [
    'set -eu',
    'tmp=$(/usr/bin/mktemp -d /private/tmp/spwn-pkg.XXXXXX)',
    'trap \'/bin/rm -rf "$tmp"\' EXIT',
    '/usr/bin/curl -fsSL --proto =https --proto-redir =https -o "$tmp/package.pkg" "$1"',
    'got=$(/usr/bin/shasum -a 256 "$tmp/package.pkg")',
    'case "$got" in "$2  "*) ;; *) echo "the package fetched is not the one its sum pins" >&2; exit 1 ;; esac',
    '/usr/sbin/installer -pkg "$tmp/package.pkg" -target /',
].join('\n');

// invariant: a package that installs for one account (`user`, Homebrew's) is told that account by the file it reads,
// `/var/tmp/.homebrew_pkg_user.plist`, which it honours only as a regular file of root, mode 0600, one link and no ACL
// (its `macos_user.sh`, Homebrew 7.0.21's package, read 2026-12-13); otherwise it takes the account at the screen, and
// fails for none, root or the login window. The step names the account the plan runs as, read as that user while the
// plan is read and shown in the plan's sentence: written into a folder of root's own, then moved over the file's place,
// so no link another account left there is followed, and removed once `installer` ended, whatever it answered. A file
// already there, an administrator's override, stops the step before anything is fetched rather than be replaced. The
// place is held after the move to what the package honours, a regular file of root, mode 0600 and one link, or the step
// stops before anything is fetched: `/var/tmp` is open to every account, which can put a folder there between the check
// and the move, and `mv` then moves the file into it; once a file of root sits in that sticky folder, no other account
// can replace it.
const forUser = [
    'set -eu',
    'p=/var/tmp/.homebrew_pkg_user.plist',
    '[ ! -e "$p" ] && [ ! -L "$p" ] || { echo "$p is already there: an administrator names the account Homebrew installs for" >&2; exit 1; }',
    'tmp=$(/usr/bin/mktemp -d /private/tmp/spwn-pkg.XXXXXX)',
    'trap \'/bin/rm -rf "$tmp"; /bin/rm -f "$p"\' EXIT',
    '/usr/bin/plutil -create xml1 "$tmp/user.plist"',
    '/usr/bin/plutil -insert HOMEBREW_PKG_USER -string "$3" "$tmp/user.plist"',
    '/usr/sbin/chown root:wheel "$tmp/user.plist"',
    '/bin/chmod 600 "$tmp/user.plist"',
    '/bin/mv -f "$tmp/user.plist" "$p"',
    '[ -f "$p" ] && [ ! -L "$p" ] && [ "$(/usr/bin/stat -f \'%u %Lp %l\' "$p")" = "0 600 1" ] || { echo "$p is not the file of root the package honours" >&2; exit 1; }',
    '/usr/bin/curl -fsSL --proto =https --proto-redir =https -o "$tmp/package.pkg" "$1"',
    'got=$(/usr/bin/shasum -a 256 "$tmp/package.pkg")',
    'case "$got" in "$2  "*) ;; *) echo "the package fetched is not the one its sum pins" >&2; exit 1 ;; esac',
    '/usr/sbin/installer -pkg "$tmp/package.pkg" -target /',
].join('\n');

// value: the account a package is handed: a name of a local account, letters, digits and `_.-`, from a letter or `_`.
export const accountName = /^[A-Za-z_][\w.-]{0,31}$/u;

// value: what Homebrew's package, the one that installs for one account, does once its pinned bytes are installed:
// its last script fetches Homebrew's newest release tag from Homebrew's own repository, still under root's `installer`
// (Homebrew 7.0.21's package, read 2026-12-13), bytes no sum of Spwn pins: an exception the plan says (RECONCILED R6).
const unpinned =
    '; the package then takes the newest release of Homebrew, which no sum of Spwn pins';

// value: the step that installs an installer package of macOS for a plugin, as root: it names the address and the
// sum, and for a package that installs for one account, that account and the release it then fetches unpinned, so
// the owner consents to the very bytes, what no sum pins, and the account before the one authorization of the plan.
export function packaged(plugin: string, pkg: Pkg, user?: string): Step {
    const sentence = `install the package ${pkg.url}, of sum sha256:${pkg.sha256}, with macOS's installer for ${plugin}`;
    const why = 'it runs an installer package of macOS, whose writes are its own';
    if (pkg.homebrew === true) {
        return writesUnknown(
            `${sentence}, for the account ${user ?? ''}${unpinned}`,
            ['/bin/sh', '-c', forUser, 'sh', pkg.url, pkg.sha256, user ?? ''],
            why,
        ).asRoot();
    }
    return writesUnknown(
        sentence,
        ['/bin/sh', '-c', installing, 'sh', pkg.url, pkg.sha256],
        why,
    ).asRoot();
}

// value: macOS's `installer`, which every Mac holds: it installs a package of the address its plugin pins by sum, as
// root, so always as an admin step; it installs the one package of those bytes, keeps no record of Spwn's, and is
// never asked what it holds: the plugin says how its app is seen (`installed-if:`).
export const pkg: Provider = {
    always: true,
    can: { batch: false, behind: false, root: 'install', versions: 'latest' },
    detect: ['true'],
    key: 'pkg',
    one: 'package',
    rank: 40,
    records: false,
    runs: { os: ['macos'] },
    says: "macOS's installer",
    writes: [],
};
