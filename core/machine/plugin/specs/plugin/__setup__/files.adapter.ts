import { createHash } from 'node:crypto';

import type { Ran } from '../../../../../extension/machine.ts';

type Home = Map<string, null | string>;

function summed(text: string): string {
    return createHash('sha256').update(text).digest('hex');
}

// value: the one block of a text between two markers, its markers and their line ends included; none is ''.
function blockOf(text: string, start: string, end: string): string {
    const from = text.indexOf(`${start}\n`);
    const to = text.indexOf(`${end}\n`);
    return from === -1 || to < from ? '' : text.slice(from, to + end.length + 1);
}

// value: a whole file placed as its step places it: over nothing, or over the bytes the plan saw; then its mark. An
// empty file placed over nothing is one line of input, told without the line ends around it.
function filePlaced(home: Home, args: readonly string[]): Ran {
    const [rel = '', mark = '', , input = ''] = args;
    const given = input.includes('\n') ? input : `\n${input}\n`;
    const [was = '', line = '', ...text] = given.split('\n');
    const content = text.join('\n');
    const now = home.get(rel);
    const held = typeof now === 'string' ? summed(now) : undefined;
    if ((was === '' && now !== undefined) || (was !== '' && held !== was)) {
        return { exit: 1, output: '' };
    }
    home.set(rel, content);
    home.set(mark, `${line}\n`);
    return { exit: 0, output: '' };
}

function fileUnplaced(home: Home, [rel = '', mark = '', plugin = '']: readonly string[]): Ran {
    const words = (home.get(mark) ?? '').split(' ');
    if (words[0] === plugin && words[3] === 'file') {
        const now = home.get(rel);
        if (typeof now === 'string' && summed(now) === words[2]) {
            home.delete(rel);
        }
        home.delete(mark);
    }
    return { exit: 0, output: '' };
}

// value: the words of the step that writes a block, by their names, then the two parts of its input.
function blockAsked(args: readonly string[]): Readonly<Record<string, string>> {
    const names = ['rel', 'start', 'end', 'at', 'mark', 'plugin', 'sum'];
    const [was = '', ...body] = (args[names.length] ?? '').split('\n');
    const said: Record<string, string> = { body: body.join('\n'), was };
    for (const [at, name] of names.entries()) {
        said[name] = args[at] ?? '';
    }
    return said;
}

// value: a block written as its step writes it: where none is, before the text or after it; over the one there.
function fileBlocked(home: Home, args: readonly string[]): Ran {
    const asked = blockAsked(args);
    const rel = asked.rel ?? '';
    const text = home.get(rel) ?? '';
    const block = `${asked.start}\n${asked.body}\n${asked.end}\n`;
    const old = blockOf(text, asked.start ?? '', asked.end ?? '');
    if ((old === '') !== (asked.was === '')) {
        return { exit: 1, output: '' };
    }
    const fresh = asked.at === 'top' ? `${block}${text}` : `${text}${block}`;
    home.set(rel, old === '' ? fresh : text.replace(old, block));
    const holds = summed(`${asked.body}\n`);
    home.set(asked.mark ?? '', `${asked.plugin} ${asked.sum} ${holds} block ${rel}\n`);
    return { exit: 0, output: '' };
}

function fileUnblocked(
    home: Home,
    [rel = '', start = '', end = '', mark = '', plugin = '']: readonly string[],
): Ran {
    const [owner] = (home.get(mark) ?? '').split(' ');
    if (owner !== plugin) {
        return { exit: 0, output: '' };
    }
    const text = home.get(rel);
    if (typeof text === 'string') {
        home.set(rel, text.replace(blockOf(text, start, end), ''));
    }
    home.delete(mark);
    return { exit: 0, output: '' };
}

// value: what the shell answers of the four scripts of a plugin's files, each known by the word it opens with.
export function fileAnswers(home: Home, line: string, args: readonly string[]): Ran | undefined {
    const [, act = ''] = /^act=file-(?<act>[a-z]+)\n/u.exec(line) ?? [];
    const acts: Readonly<Record<string, (home: Home, args: readonly string[]) => Ran>> = {
        block: fileBlocked,
        place: filePlaced,
        unblock: fileUnblocked,
        unplace: fileUnplaced,
    };
    return acts[act]?.(home, args);
}
