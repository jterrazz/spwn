import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Ran } from '../../../../../extension/machine.ts';
import { fileAnswers } from './files.adapter.ts';

// value: the home of a machine of the world: each path from `$HOME` it holds, a file by its text or a folder (`null`).
export type Home = Map<string, null | string>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordOf(value: unknown): Record<string, unknown> {
    return isRecord(value) ? value : {};
}

function objectOf(text: null | string | undefined): Record<string, unknown> {
    const parsed: unknown =
        text === undefined || text === null || text.trim() === '' ? {} : JSON.parse(text);
    return recordOf(parsed);
}

function same(one: unknown, other: unknown): boolean {
    return JSON.stringify(one ?? null) === JSON.stringify(other ?? null);
}

// value: the paths of the home a path with a `*` names, each a file, as the shell's glob names them.
function globbed(home: Home, path: string): readonly string[] {
    const pattern = new RegExp(
        `^${path
            .split('*')
            .map((part) => part.replaceAll(/[.+?^${}()|[\]\\]/gu, String.raw`\$&`))
            .join('[^/]+')}$`,
        'u',
    );
    return [...home.entries()]
        .filter(([one, text]) => text !== null && pattern.test(one))
        .map(([one]) => one)
        .toSorted();
}

function readOne(home: Home, path: string): string {
    const at = home.get(path);
    if (at === undefined) {
        return `\n==spwn-home== ${path} none\n`;
    }
    return at === null ? `\n==spwn-home== ${path} dir\n` : `\n==spwn-home== ${path} file\n${at}`;
}

// value: how a skill Spwn placed stands, told after its mark. This home keeps no file of a skill, so each is as it was
// placed unless a file `by-hand` is laid in it, and its mark holds no sum of them; the real shell proves the rest (`agents/kept.test.ts`).
function stood(home: Home, path: string): string {
    const place = path.replace(/\/\.spwn-skill$/u, '');
    const as = home.has(`${place}/by-hand`) ? 'changed' : 'same';
    return place === path ? '' : `\n==spwn-home== ${place} ${as}\n`;
}

function read(home: Home, paths: readonly string[], held: ReadonlySet<string>): Ran {
    const parts = paths.flatMap((path) =>
        path.includes('*')
            ? globbed(home, path).map(
                  (one) => `\n==spwn-home== ${one} file\n${home.get(one) ?? ''}${stood(home, one)}`,
              )
            : [readOne(home, path)],
    );
    const found = [
        ...(held.has('jq') ? ['\n==spwn-home== jq file\n'] : []),
        ...(held.has('git') ? ['\n==spwn-home== git file\n'] : []),
        ...(held.has('stub') ? ['\n==spwn-home== git stub\n'] : []),
    ].join('');
    return { exit: 0, output: `${parts.join('')}${found}` };
}

function placed(
    home: Home,
    [url = '', commit = '', path = '', , place = '', plugin = '', sum = '']: readonly string[],
): Ran {
    if (home.has(place) && !home.has(`${place}/.spwn-skill`)) {
        return { exit: 1, output: '' };
    }
    if (home.get(`${place}/SKILL.md`) === 'mine\n') {
        return { exit: 1, output: '' };
    }
    home.set(place, null);
    home.set(`${place}/.spwn-skill`, `${url} ${path} ${commit} ${plugin} ${sum}\n`);
    return { exit: 0, output: '' };
}

function unplaced(home: Home, [place = '', plugin = '']: readonly string[]): Ran {
    const owner = (home.get(`${place}/.spwn-skill`) ?? '').trim().split(/\s+/u)[3];
    if (plugin !== '' && owner === plugin) {
        if (home.get(`${place}/SKILL.md`) === 'mine\n') {
            return { exit: 0, output: `~/${place} stays: it is no longer as Spwn placed it\n` };
        }
        home.delete(place);
        home.delete(`${place}/.spwn-skill`);
    }
    return { exit: 0, output: '' };
}

// value: the entry a step is handed, and the one it replaces.
function handedIn(input: string): readonly unknown[] {
    const list: unknown = JSON.parse(input);
    return Array.isArray(list) ? list : [];
}

function entered(
    home: Home,
    [
        file = '',
        ledger = '',
        key = '',
        name = '',
        plugin = '',
        sum = '',
        input = '',
    ]: readonly string[],
): Ran {
    const config = objectOf(home.get(file));
    const kept = objectOf(home.get(ledger));
    const [value, before] = handedIn(input);
    const current = recordOf(config[key])[name];
    if (current !== undefined && !same(current, before) && !same(current, value)) {
        return { exit: 5, output: `jq: error: the entry ${name} is not spwn's\n` };
    }
    kept[name] = { entry: value, plugin, sum };
    config[key] = { ...recordOf(config[key]), [name]: value };
    home.set(ledger, JSON.stringify(kept, undefined, 2));
    home.set(file, JSON.stringify(config, undefined, 2));
    return { exit: 0, output: '' };
}

function unentered(
    home: Home,
    [file = '', ledger = '', key = '', name = '', plugin = '', input = '']: readonly string[],
): Ran {
    if (recordOf(objectOf(home.get(ledger))[name]).plugin !== plugin) {
        return { exit: 0, output: '' };
    }
    const config = objectOf(home.get(file));
    const held = recordOf(config[key]);
    const [told] = handedIn(input);
    if (same(held[name], told)) {
        const { [name]: _gone, ...rest } = held;
        config[key] = rest;
        home.set(file, JSON.stringify(config, undefined, 2));
    }
    const kept = objectOf(home.get(ledger));
    const { [name]: _forgotten, ...left } = kept;
    home.set(ledger, JSON.stringify(left, undefined, 2));
    return { exit: 0, output: '' };
}

// value: a text with every whole block between the markers given cut out, as awk cuts it: a start with no end after it
// keeps itself and every line after it, and an end with no start before it stays; with an owner given, a block whose
// first line does not say it stays whole.
function cut(text: string, start: string, end: string, owner?: string): string {
    const lines = text.split('\n');
    let held: string[] | undefined;
    const kept: string[] = [];
    for (const line of lines.slice(0, lines.at(-1) === '' ? -1 : undefined)) {
        if (held !== undefined && line === end) {
            if (owner !== undefined && !(held[1] ?? end).startsWith(owner)) {
                kept.push(...held, line);
            }
            held = undefined;
        } else if (held === undefined) {
            if (line === start) {
                held = [line];
            } else {
                kept.push(line);
            }
        } else {
            held.push(line);
        }
    }
    kept.push(...(held ?? []));
    return kept.length === 0 ? '' : `${kept.join('\n')}\n`;
}

function blocked(
    home: Home,
    [file = '', start = '', end = '', plugin = '', body = '']: readonly string[],
): Ran {
    const owner = body === '' ? `# spwn plugin ${plugin} ` : undefined;
    const text = cut(home.get(file) ?? '', start, end, owner);
    home.set(file, body === '' ? text : `${text}${start}\n${body}\n${end}\n`);
    return { exit: 0, output: '' };
}

// value: the words of a step, then the text of its input without the line that ends it.
function whole(argv: readonly string[]): readonly string[] {
    return argv.at(-2) === '<'
        ? [...argv.slice(0, -2), (argv.at(-1) ?? '').replace(/(?:^|\n)spwn-end$/u, '')]
        : argv;
}

// value: what the shell answers, `jq` and `git` held or not, of the reads and writes of agents' skills and MCP
// servers, each known by its script: the one read of the home, a skill placed and taken back, a JSON entry written and
// taken back by jq, a TOML block.
export function homeAnswers(
    home: Home,
    held: ReadonlySet<string>,
    argv: readonly string[],
): Ran | undefined {
    const [program, flag, line = '', , ...args] = whole(argv);
    if (program !== '/bin/sh' || flag !== '-c') {
        return undefined;
    }
    if (line.includes('==spwn-home==')) {
        return read(home, args, held);
    }
    if (line.startsWith('act=file-')) {
        return fileAnswers(home, line, args);
    }
    if (line.includes(' init -q --template=')) {
        return placed(home, args);
    }
    if (line.includes('p=$2 o=')) {
        return unplaced(home, args);
    }
    if (line.includes('{was: $old}')) {
        return entered(home, args);
    }
    if (line.includes('del(.[$k][$n])')) {
        return unentered(home, args);
    }
    if (line.includes('awk -v b=')) {
        return blocked(home, args);
    }
    return line === ':' ? { exit: 0, output: '' } : undefined;
}

// value: a machine of the proofs whose home holds no agent's file and no `jq` or `git` beside it: the one read of the
// home answers what the steps of a plugin's files placed there and every other path as nothing, and every other
// command is answered as the machine was told.
export function homeless<M extends Machine>(machine: M): M {
    const told = machine.run.bind(machine);
    const empty: Home = new Map();
    Object.defineProperty(machine, 'run', {
        value: async (...given: Parameters<Machine['run']>): Promise<Ran> => {
            const [, ...argv] = given;
            const line = argv[2] ?? '';
            const reads = line.includes('==spwn-home==') || line.startsWith('act=file-');
            return reads
                ? await Promise.resolve(
                      homeAnswers(empty, new Set(), argv) ?? { exit: 1, output: '' },
                  )
                : await told(...given);
        },
    });
    return machine;
}
