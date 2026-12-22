import type { Ran } from '../../../../../extension/machine.ts';

// value: what Bun and uv answer when asked their version: each answers once it is on the machine.
export function versionOf(held: ReadonlySet<string>, argv: readonly string[]): Ran | undefined {
    const [program = '', verb] = argv;
    const said = new Map([
        ['bun', '1.4.5\n'],
        ['uv', 'uv 0.9.0\n'],
    ]).get(program);
    return verb === '--version' && said !== undefined && held.has(program)
        ? { exit: 0, output: said }
        : undefined;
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

// value: what uv answers, once it is on the machine: the tools it holds, each `name vX.Y.Z`, and an install at a
// version, which puts the tool on it under its name as uv keeps it, lower case with every run of `-`, `_` and `.` one
// `-` (uv 0.13.13 on a bench: `uv tool install Pre_Commit`, then `uv tool list` prints `pre-commit v4.7.0`). With no
// uv, a shell finds no program `uv`.
export function uvAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    if (argv[0] !== 'uv') {
        return undefined;
    }
    if (!held.has('uv')) {
        return { exit: 127, output: 'uv: command not found\n' };
    }
    const [, verb, sub, asked] = argv;
    if (verb !== 'tool') {
        return { exit: 1, output: '' };
    }
    if (sub === 'list') {
        const listed = [...held].filter((one) => one.startsWith('uv:'));
        return {
            exit: 0,
            output: listed.map((one) => `${one.slice('uv:'.length)} v1.0.0\n`).join(''),
        };
    }
    if (sub === 'install' && asked !== undefined) {
        held.add(`uv:${(asked.split('==')[0] ?? '').toLowerCase().replaceAll(/[-_.]+/gu, '-')}`);
        return { exit: 0, output: '' };
    }
    return { exit: 1, output: '' };
}
