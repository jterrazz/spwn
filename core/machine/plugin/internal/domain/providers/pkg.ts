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
    'tmp=$(/usr/bin/mktemp -d)',
    'trap \'/bin/rm -rf "$tmp"\' EXIT',
    '/usr/bin/curl -fsSL --proto =https -o "$tmp/package.pkg" "$1"',
    'got=$(/usr/bin/shasum -a 256 "$tmp/package.pkg")',
    'case "$got" in "$2  "*) ;; *) echo "the package fetched is not the one its sum pins" >&2; exit 1 ;; esac',
    '/usr/sbin/installer -pkg "$tmp/package.pkg" -target /',
].join('\n');

// value: the step that installs an installer package of macOS for a plugin, as root: it names the address and the
// sum, so the owner consents to the very bytes before the one authorization of the plan.
export function packaged(plugin: string, pkg: Pkg): Step {
    return writesUnknown(
        `install the package ${pkg.url}, of sum sha256:${pkg.sha256}, with macOS's installer for ${plugin}`,
        ['/bin/sh', '-c', installing, 'sh', pkg.url, pkg.sha256],
        'it runs an installer package of macOS, whose writes are its own',
    ).asRoot();
}

// value: macOS's `installer`, which every Mac holds: it installs a package of the address its plugin pins by sum, as
// root, so always as an admin step; it installs the one package of those bytes, keeps no record of Spwn's, and is
// never asked what it holds: the plugin says how its app is seen (`present:`).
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
