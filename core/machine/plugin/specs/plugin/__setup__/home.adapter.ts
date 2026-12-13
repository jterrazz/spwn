import type { Ran } from '../../../../../extension/machine.ts';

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

function read(home: Home, paths: readonly string[], jq: boolean): Ran {
    const parts = paths.map((path) => {
        const at = home.get(path);
        if (at === undefined) {
            return `\n==spwn-home== ${path} none\n`;
        }
        return at === null
            ? `\n==spwn-home== ${path} dir\n`
            : `\n==spwn-home== ${path} file\n${at}`;
    });
    return { exit: 0, output: `${parts.join('')}${jq ? '\n==spwn-home== jq file\n' : ''}` };
}

function placed(
    home: Home,
    [url = '', commit = '', path = '', , place = '']: readonly string[],
): Ran {
    if (home.has(place) && !home.has(`${place}/.spwn-skill`)) {
        return { exit: 1, output: '' };
    }
    home.set(place, null);
    home.set(`${place}/.spwn-skill`, `${url} ${path} ${commit}\n`);
    return { exit: 0, output: '' };
}

function unplaced(home: Home, [place = '']: readonly string[]): Ran {
    if (home.has(`${place}/.spwn-skill`)) {
        home.delete(place);
        home.delete(`${place}/.spwn-skill`);
    }
    return { exit: 0, output: '' };
}

function entered(
    home: Home,
    [file = '', ledger = '', key = '', name = '', now = '', old = '']: readonly string[],
): Ran {
    const config = objectOf(home.get(file));
    const kept = objectOf(home.get(ledger));
    const value: unknown = JSON.parse(now);
    const current = recordOf(config[key])[name];
    const before: unknown = JSON.parse(old);
    if (!same(current, before) && !same(current, value)) {
        return { exit: 5, output: `jq: error: the entry ${name} is not spwn's\n` };
    }
    kept[name] = value;
    config[key] = { ...recordOf(config[key]), [name]: value };
    home.set(ledger, JSON.stringify(kept, undefined, 2));
    home.set(file, JSON.stringify(config, undefined, 2));
    return { exit: 0, output: '' };
}

function unentered(
    home: Home,
    [file = '', ledger = '', key = '', name = '', written = '']: readonly string[],
): Ran {
    const config = objectOf(home.get(file));
    const held = recordOf(config[key]);
    const told: unknown = JSON.parse(written);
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
// keeps itself and every line after it, and an end with no start before it stays.
function cut(text: string, start: string, end: string): string {
    const lines = text.split('\n');
    let held: string[] | undefined;
    const kept: string[] = [];
    for (const line of lines.slice(0, lines.at(-1) === '' ? -1 : undefined)) {
        if (held !== undefined && line === end) {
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

function blocked(home: Home, [file = '', start = '', end = '', body = '']: readonly string[]): Ran {
    const text = cut(home.get(file) ?? '', start, end);
    home.set(file, body === '' ? text : `${text}${start}\n${body}\n${end}\n`);
    return { exit: 0, output: '' };
}

// value: what the shell answers of the reads and writes of agents' skills and MCP servers, each known by its script:
// the one read of the home, a skill placed and taken back, a JSON entry written and taken back by jq, a TOML block.
export function homeAnswers(home: Home, jq: boolean, argv: readonly string[]): Ran | undefined {
    const [program, flag, line = '', , ...args] = argv;
    if (program !== '/bin/sh' || flag !== '-c') {
        return undefined;
    }
    if (line.includes('==spwn-home==')) {
        return read(home, args, jq);
    }
    if (line.includes('git init')) {
        return placed(home, args);
    }
    if (line.includes('.spwn-skill" ]; then rm')) {
        return unplaced(home, args);
    }
    if (line.includes('--argjson old')) {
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
