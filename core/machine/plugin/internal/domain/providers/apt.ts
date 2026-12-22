import { writes } from '../../../../../kernel/step/step.ts';
import type { Provider } from '../../../contract/provider.ts';
import { saidInC } from '../spoken.ts';
import { exactly, fields, lines } from './read.ts';

const written = ['/usr', '/etc', '/var/lib/dpkg'];

// value: the version apt holds a name at, when every package `apt-cache show` answers is named that very name: a
// pattern, apt's mark of an install, an architecture or a release answer one named otherwise, a virtual one none.
function holds(name: string, output: string): string {
    const packages = fields(output, 'Package');
    return packages.every((one) => one === name) ? (fields(output, 'Version')[0] ?? '') : '';
}

// value: the version apt holds each of several names at, read from one `apt-cache show` of them all: a stanza a line
// apart each, its first `Package` and `Version`; a name is answered by the first stanza named that very name, and one
// no stanza names is left out.
function newest(names: readonly string[], output: string): ReadonlyMap<string, string> {
    const asked = new Set(names);
    const found = new Map<string, string>();
    for (const stanza of output.split(/\n\s*\n/u)) {
        const [pkg = ''] = fields(stanza, 'Package');
        const [at = ''] = fields(stanza, 'Version');
        if (asked.has(pkg) && !found.has(pkg) && at !== '') {
            found.set(pkg, at);
        }
    }
    return found;
}

// value: apt, the home manager of a Debian guest: always on it, its installs run as root at the very version the
// plan named (`<name>=<version>`) and never by removing another package, and a removal takes the names given alone, never what they pulled in.
export const apt: Provider = {
    can: { batch: true, behind: true, root: 'install', versions: 'names' },
    detect: ['apt-get', '--version'],
    dump: {
        asks: ['apt-mark', 'showmanual'],
        holds: (output) => lines(output).map((name) => ({ name })),
    },
    exact: {
        asks: (name, options) => ['apt-cache', ...options, 'show', '--no-all-versions', name],
        holds,
    },
    home: 'linux',
    install: ({ pkg, plugin, version }) =>
        writes(
            `install ${exactly(pkg, version)} with apt for ${plugin}`,
            saidInC(['apt-get', 'install', '-y', '-qq', '--no-remove', `${pkg}=${version}`]),
            ...written,
        ),
    key: 'apt',
    newest: {
        asks: (names, options) => ['apt-cache', ...options, 'show', '--no-all-versions', ...names],
        holds: newest,
    },
    one: 'package',
    rank: 10,
    records: true,
    remove: (pkgs, plugin) => [
        writes(
            `remove ${pkgs.join(', ')} with apt for ${plugin}`,
            ['apt-get', 'remove', '-y', '-qq', ...pkgs],
            ...written,
        ),
    ],
    runs: { family: 'debian', os: ['linux'] },
    says: 'apt',
    update: ({ pkg, plugin, version }) =>
        writes(
            `update ${exactly(pkg, version)} with apt for ${plugin}`,
            saidInC([
                'apt-get',
                'install',
                '-y',
                '-qq',
                '--no-remove',
                '--only-upgrade',
                `${pkg}=${version}`,
            ]),
            ...written,
        ),
    writes: written,
};
