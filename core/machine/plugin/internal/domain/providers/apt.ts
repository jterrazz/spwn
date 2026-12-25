import { writes } from '../../../../../kernel/step/step.ts';
import type { Moved, Provider } from '../../../contract/provider.ts';
import { aptCache, aptGet, aptMark } from '../pathed.ts';
import { saidInC } from '../spoken.ts';
import { exactly, fields, lines } from './read.ts';

// value: the packages apt lists under one of its headings, an indented line each, as `-V` prints them.
function under(output: string, heading: string): readonly string[] {
    const said = output.split('\n');
    const from = said.indexOf(heading) + 1;
    const past = said.slice(from).findIndex((line) => !line.startsWith(' '));
    return from === 0 ? [] : said.slice(from, past === -1 ? undefined : from + past);
}

const removing = 'The following packages will be REMOVED:';
const replacing = [
    'The following packages will be upgraded:',
    'The following packages will be DOWNGRADED:',
];

// value: what an install of apt would replace: a line `<name> (<there> => <to come>)` under one of its two headings.
// invariant: one that would remove a package is no answer, however apt ends.
function moves(output: string): readonly Moved[] | undefined {
    if (output.split('\n').includes(removing)) {
        return undefined;
    }
    return replacing
        .flatMap((heading) => under(output, heading))
        .flatMap((line) => {
            const { from, name, to } =
                /^ +(?<name>[^\s:]+)(?::\S+)? \((?<from>\S+) => (?<to>[^)\s]+)\)/u.exec(line)
                    ?.groups ?? {};
            return name === undefined || from === undefined || to === undefined
                ? []
                : [{ from, name, to }];
        });
}

// value: the packages an install of apt would remove, each without its architecture or the mark of a purge.
function removes(output: string): readonly string[] {
    const names = under(output, removing).map((line) => line.trim().split(/\s+/u)[0] ?? '');
    return [...new Set(names.map((name) => name.replace(/(?::\S+)?\*?$/u, '')))];
}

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

// invariant: a package of another name in the answer came for a name that is none of its own, which no stanza says, so
// each name is then asked alone. A run keeps a mebibyte of what a guest prints and says nothing of the rest, and apt ends
// every stanza with an empty line: the last one, when none ends it, may be cut within its version, and is left out.
function apart(names: readonly string[], output: string): ReadonlyMap<string, string> {
    const found = new Map<string, string>();
    for (const stanza of output.split(/\n\s*\n/u).filter((one) => one.trim() !== '')) {
        const [pkg = ''] = fields(stanza, 'Package');
        if (!names.includes(pkg)) {
            return new Map();
        }
        const before = found.get(pkg);
        found.set(pkg, before === undefined ? stanza : `${before}\n\n${stanza}`);
    }
    if (!output.endsWith('\n\n')) {
        found.delete([...found.keys()].at(-1) ?? '');
    }
    return found;
}

// value: apt, the home manager of a Debian guest: always on it, its installs run as root at the very version the
// plan named (`<name>=<version>`) and never by removing another package, and a removal takes the names given alone, never what they pulled in.
export const apt: Provider = {
    can: { batch: true, behind: true, root: 'install', versions: 'names' },
    detect: [aptGet, '--version'],
    // invariant: `--print-uris` names what an install would fetch and installs nothing, as the user. `-s` answers the same
    // and orders every step of it first, seven times as long for a role. Never `-y`: with it apt refuses a downgrade.
    dry: {
        asks: (asked, { options, update }) => [
            aptGet,
            ...options,
            '-V',
            '--print-uris',
            'install',
            '--no-remove',
            ...(update ? ['--only-upgrade'] : []),
            ...asked.map((one) => `${one.name}=${one.version}`),
        ],
        moves,
        removes,
    },
    dump: {
        asks: [aptMark, 'showmanual'],
        holds: (output) => lines(output).map((name) => ({ name })),
    },
    exact: {
        asks: (name, options) => [aptCache, ...options, 'show', '--no-all-versions', name],
        apart,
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
        asks: (names, options) => [aptCache, ...options, 'show', '--no-all-versions', ...names],
        holds: newest,
    },
    one: 'package',
    rank: 10,
    records: true,
    remove: (pkgs, plugin, along = []) => [
        writes(
            `remove ${pkgs.join(', ')} with apt for ${plugin}${along.length === 0 ? '' : `, and with it ${along.join(', ')}, which its install brought`}`,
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
