import type { Ran } from '../../../../../extension/machine.ts';

// value: what Bun and uv answer when asked their version: each answers once it is on the machine.
export function versionOf(held: ReadonlySet<string>, argv: readonly string[]): Ran | undefined {
    const [program = '', verb] = argv;
    const said = new Map([
        ['bun', '1.4.5\n'],
        ['uv', 'uv 0.9.0\n'],
    ]).get(program);
    if (verb !== '--version' || said === undefined || !held.has(program)) {
        return undefined;
    }
    return held.has(`${program}-failing`) ? { exit: 3, output: '' } : { exit: 0, output: said };
}

// value: what the Python index answers of a project, asked by curl as the user: the one project of that very name at
// 1.0.0.
export function indexAnswers(argv: readonly string[]): Ran | undefined {
    const project =
        /^curl -fsSL --globoff --connect-timeout 20 --max-time 60 --max-filesize 67108864 https:\/\/pypi\.org\/pypi\/(?<name>[^/]+)\/json$/u.exec(
            argv.join(' '),
        )?.groups?.name;
    return project === undefined
        ? undefined
        : { exit: 0, output: `{"info":{"name":"${project}","version":"1.0.0"}}\n` };
}

// value: a name as uv keeps it: lower case, every run of `-`, `_` and `.` one `-`.
export function uvName(asked: string): string {
    return asked.toLowerCase().replaceAll(/[-_.]+/gu, '-');
}

// value: what uv lists, each `name vX.Y.Z`: 1.0.0, or 0.9.0 for a tool held with the mark `uv-behind:`; and, asked for
// its folders too, a `folder/<name>` line each. A tool marked `uv-broken:` has its folder and is left out of the list, as
// uv 0.14.0 leaves one whose own file is broken, with exit 0.
function listing(held: ReadonlySet<string>, folders: boolean): Ran {
    const marked = (mark: string) =>
        [...held].filter((one) => one.startsWith(mark)).map((one) => one.slice(mark.length));
    const tools = marked('uv:');
    const listed = tools.map(
        (name) => `${name} v${held.has(`uv-behind:${name}`) ? '0.9.0' : '1.0.0'}\n- ${name}\n`,
    );
    const kept = folders
        ? [...tools, ...marked('uv-broken:')].map((name) => `folder/${name}\n`)
        : [];
    return { exit: 0, output: [...listed, ...kept].join('') };
}

// value: what `uv tool <verb>` does to a name: an install at a version changes nothing of a tool it holds at it, and
// is refused, exit 2, where a command of that name is there already (`command:<name>`); a removal fails for a tool it lacks.
function changing(held: Set<string>, verb: string, name: string): Ran {
    if (verb === 'uninstall') {
        return { exit: held.delete(`uv:${name}`) ? 0 : 2, output: '' };
    }
    if (verb !== 'install' || name === '' || held.has(`command:${name}`)) {
        return {
            exit: 2,
            output: `error: Executable already exists: ${name} (use \`--force\` to overwrite)\n`,
        };
    }
    const behind = held.delete(`uv-behind:${name}`);
    if (behind || !held.has(`uv:${name}`)) {
        held.add(`uv:${name}`);
    }
    return { exit: 0, output: '' };
}

// value: what uv answers, once it is on the machine, as uv 0.14.0 does in a real Ubuntu. With no uv, a shell finds no
// program `uv`.
export function uvAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    const [program, flag, , first] = argv;
    const folders = program === '/bin/sh' && flag === '-c' && first === 'uv';
    if (program !== 'uv' && !folders) {
        return undefined;
    }
    return down(held) ?? answered(held, argv, folders);
}

// value: what a machine without uv answers, or one whose uv fails (`uv-failing`).
function down(held: ReadonlySet<string>): Ran | undefined {
    if (!held.has('uv')) {
        return { exit: 127, output: 'uv: command not found\n' };
    }
    return held.has('uv-failing') ? { exit: 3, output: '' } : undefined;
}

function answered(held: Set<string>, argv: readonly string[], folders: boolean): Ran {
    const line = argv.join(' ');
    if (folders || line === 'uv tool list') {
        return listing(held, folders);
    }
    const asked = /^uv tool (?<verb>\S+) (?<name>[^\s=]+)/u.exec(line)?.groups;
    return asked === undefined
        ? { exit: 1, output: '' }
        : changing(held, asked.verb ?? '', uvName(asked.name ?? ''));
}
