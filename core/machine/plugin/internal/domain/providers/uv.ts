import { writes } from '../../../../../kernel/step/step.ts';
import type { Dumped, Provider } from '../../../contract/provider.ts';
import { unheard, within } from '../bounded.ts';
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

function tools(output: string): readonly string[] {
    return listed(output).map((one) => one.name);
}

// value: what the Python index may take to answer of one project, whose every release it lists.
const index = { bytes: 64 * 1_048_576, seconds: 60 };

function indexOf(name: string): string {
    return `https://pypi.org/pypi/${name}/json`;
}

// value: uv, which installs a tool written in Python into the user's home, each in its own environment, at the very
// version the plan named (`<name>==<version>`); the version is read from the Python index uv installs from, asked as
// the user over https. It keeps no install record, as Bun does not.
export const uv: Provider = {
    can: { batch: false, behind: true, root: 'never', versions: 'names' },
    detect: ['uv', '--version'],
    dump: { asks: ['uv', 'tool', 'list'], holds: listed },
    exact: {
        asks: (name) => ['curl', '-fsSL', '--globoff', ...within(index), indexOf(name)],
        unheard: (name, exit) => unheard(indexOf(name), exit, index),
        holds,
    },
    globals: { asks: ['uv', 'tool', 'list'], names: tools, normal },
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
    records: false,
    runs: { os: ['linux', 'macos'] },
    says: 'uv',
    writes: written,
};
