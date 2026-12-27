import { writes } from '../../../../../kernel/step/step.ts';
import type { Dumped, Provider } from '../../../contract/provider.ts';
import { unheard, within } from '../bounded.ts';
import { curl } from '../pathed.ts';
import { exactly, held, printed, text } from './read.ts';

const written = ['.local/share', '.local/bin'];

// value: a name as the Python index compares it: lower case, every run of `-`, `_` and `.` one `-` (PEP 503).
function normal(name: string): string {
    return name.toLowerCase().replaceAll(/[-_.]+/gu, '-');
}

// value: the version the Python index holds a project at, when the project it answers is that very name, compared as
// the index compares names.
function holds(name: string, output: string): string {
    const info = held(Reflect.get(printed(output) ?? {}, 'info'));
    return normal(text(info, 'name')) === normal(name) ? text(info, 'version') : '';
}

// value: the tools uv holds, as `uv tool list` prints them: a line `name vX.Y.Z` per tool, its commands under it.
function listed(output: string): readonly Dumped[] {
    return output.split('\n').flatMap((line) => {
        const read = /^(?<tool>[a-z0-9][a-z0-9._-]*) v(?<version>\S+)$/u.exec(line.trim())?.groups;
        return read?.tool === undefined ? [] : [{ name: read.tool, version: read.version }];
    });
}

// value: the tools uv lists, then a line `folder/<name>` for each folder it keeps one in. uv leaves a tool whose own file
// is broken out of its list, and still ends 0. Its usual folder closes the PATH, so a uv a short PATH misses is found.
const holding = [
    'PATH="$PATH:$HOME/.local/bin"',
    'uv tool list || exit 1',
    'root=$(uv tool dir) && [ -n "$root" ] || exit 1',
    'for one in "$root"/*/; do',
    '    [ ! -d "$one" ] || echo "folder/$(/usr/bin/basename "$one")"',
    'done',
].join('\n');

function folders(output: string): readonly string[] {
    return output.split('\n').flatMap((line) => {
        const folder = /^folder\/(?<name>\S+)$/u.exec(line.trim())?.groups?.name;
        return folder === undefined ? [] : [folder];
    });
}

// invariant: a tool with a folder is held, whether the list names it or not: it is never taken for one to install.
function tools(output: string): readonly string[] {
    return [...new Set([...listed(output).map((one) => one.name), ...folders(output)])];
}

// invariant: a tool uv keeps a folder of and does not list is neither there nor absent.
function broken(output: string): readonly string[] {
    const names = new Set(listed(output).map((one) => normal(one.name)));
    return folders(output).filter((one) => !names.has(normal(one)));
}

// value: what the Python index may take to answer of one project, whose every release it lists.
const index = { bytes: 64 * 1_048_576, seconds: 60 };

function indexOf(name: string): string {
    return `https://pypi.org/pypi/${name}/json`;
}

// value: uv, which installs a tool written in Python into the user's home, each in its own environment, at the very
// version the plan named (`<name>==<version>`); the version is read from the Python index uv installs from, asked as
// the user over https.
export const uv: Provider = {
    taken: (said) =>
        /^error: Executables? already exists?: (?<names>[^(\n]+)/mu
            .exec(said)
            ?.groups?.names?.trim(),
    can: { batch: false, behind: true, root: 'never', versions: 'names' },
    detect: ['uv', '--version'],
    dump: { asks: ['uv', 'tool', 'list'], holds: listed },
    exact: {
        asks: (name) => [curl, '-fsSL', '--globoff', ...within(index), indexOf(name)],
        unheard: (name, { exit }) => unheard(indexOf(name), exit, index),
        holds,
    },
    globals: { asks: ['/bin/sh', '-c', holding, 'uv'], broken, names: tools, normal },
    install: ({ pkg, plugin, version }) =>
        writes(
            `install ${exactly(pkg, version)} with uv for ${plugin}`,
            ['uv', 'tool', 'install', `${pkg}==${version}`],
            ...written,
        ),
    key: 'uv',
    later: (pkg, plugin, checked) =>
        writes(
            `install ${pkg} with uv for ${plugin}${checked}`,
            ['uv', 'tool', 'install', pkg],
            ...written,
        ),
    one: 'tool',
    rank: 30,
    records: true,
    remove: (pkgs, plugin) =>
        pkgs.map((pkg) =>
            writes(
                `remove ${pkg} with uv for ${plugin}`,
                ['uv', 'tool', 'uninstall', pkg],
                ...written,
            ),
        ),
    runs: { os: ['linux', 'macos'] },
    says: 'uv',
    update: ({ pkg, plugin, version }) =>
        writes(
            `update ${exactly(pkg, version)} with uv for ${plugin}`,
            ['uv', 'tool', 'install', `${pkg}==${version}`],
            ...written,
        ),
    writes: written,
};
