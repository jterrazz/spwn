import type { Change } from '../../amend.ts';
import { mapping, sequence } from '../../node.ts';
import type { Node } from '../../node.ts';
import { Reading } from '../../reading.ts';
import { tree } from '../../tree.ts';

// value: what a document says, its places left out: a scalar with its form, a list, or its keys in order.
type Said = readonly Said[] | string | { readonly keys: readonly (readonly [string, Said])[] };

const text = 1;

function said(node: Node | undefined): Said {
    if (node === undefined) {
        return '';
    }
    if (node.form === sequence) {
        return node.items.map(said);
    }
    return node.form === mapping
        ? { keys: node.keys.map((key, at) => [key.text, said(node.items[at])] as const) }
        : `${String(node.form)} ${node.text}`;
}

function rootOf(raw: string): Node {
    const reading = new Reading({ file: '', head: '', see: '' });
    const root = tree(raw, reading);
    if (root === null || reading.count > 0) {
        throw new TypeError(`${reading.refusals[0]?.says ?? ''}: ${raw}`);
    }
    return root;
}

export function saidOf(raw: string): string {
    return JSON.stringify(said(rootOf(raw)));
}

export function changesOf(names: readonly string[]): readonly Change[] {
    const list = { by: 'name', key: 'tools' };
    return [
        ...names.map((item) => ({ ...list, does: 'drop', item }) as const),
        { ...list, does: 'add', item: '@new/one' },
        { ...list, beside: { via: 'x' }, does: 'add', item: 'new' },
        { by: 'name', does: 'add', item: 'new', key: 'absent' },
    ];
}

function addedTo(change: Change & { readonly does: 'add' }): Said {
    const name = `${String(text)} ${change.item}`;
    return change.beside === undefined
        ? name
        : {
              keys: [
                  ['name', name],
                  ['via', '1 x'],
              ],
          };
}

// value: what a document must say once an item is added or dropped, worked out without the code under test. A drop of
// what is not there leaves the document as it is.
export function expected(raw: string, change: Change): string {
    const root = rootOf(raw);
    if (change.does === 'set') {
        return saidOf(raw);
    }
    const [, list] = root.key(change.key);
    const items = list?.items ?? [];
    const kept = items.filter((one) => (one.key('name')[1] ?? one).text !== change.item);
    const there = kept.length < items.length;
    if (there === (change.does === 'add')) {
        return saidOf(raw);
    }
    const next = [...kept.map(said), ...(change.does === 'add' ? [addedTo(change)] : [])];
    const keys = root.keys.map((key, at) => [key.text, said(root.items[at])] as const);
    const at = keys.findIndex(([key]) => key === change.key);
    return JSON.stringify({
        keys: keys.toSpliced(at === -1 ? keys.length : at, 1, [change.key, next]),
    });
}

const texts = new Set(['# not a comment', '# text']);

function commented(line: string): boolean {
    return line.trimStart().startsWith('#') && !texts.has(line.trim());
}

function begins(line: string): boolean {
    return line.trim() === '' || commented(line) || /^(?:\S| *- )/u.test(line);
}

// value: the lines of what starts at a place: up to the next item, key, comment or empty line.
function blockAt(lines: readonly string[], from: number): string {
    const more = lines.slice(from + 1).findIndex((line) => begins(line));
    return lines.slice(from, more === -1 ? lines.length : from + 1 + more).join('\n');
}

// value: each comment on a line of its own, with what it stands above: nothing when an empty line follows.
function above(lines: readonly string[]): Map<string, string> {
    const found = new Map<string, string>();
    for (const [at, line] of lines.entries()) {
        if (commented(line)) {
            const next = lines.findIndex((one, place) => place > at && !commented(one));
            found.set(line, next === -1 ? '' : blockAt(lines, next));
        }
    }
    return found;
}

function linesOf(raw: string): readonly string[] {
    return raw.replace('\u{FEFF}', '').split(/\r?\n/u);
}

// value: how far a line of content stands from the margin.
function columnOf(line: string): number {
    return line.length - line.trimStart().length;
}

// value: the name of what a line is written for: the key at the margin it is under, and the item of its list.
function ownerAt(lines: readonly string[], at: number): string {
    const key = lines.findLastIndex((line, place) => place <= at && /^[a-z]/u.test(line));
    const item = lines.findLastIndex((line, place) => place <= at && /^ *- /u.test(line));
    const name = item > key ? /\bi\d|\bnew\b|@new\/one/u.exec(blockAt(lines, item))?.[0] : '';
    return `${/^\w+/u.exec(lines[key] ?? '')?.[0] ?? ''} ${name ?? ''}`;
}

// value: whom each comment on a line of its own belongs to, by its column alone: the nearest line above it that begins
// further left. One at the margin belongs to nobody.
export function ownersOf(raw: string): Map<string, string> {
    const lines = linesOf(raw);
    const found = new Map<string, string>();
    for (const [at, line] of lines.entries()) {
        if (commented(line)) {
            const owner = lines.findLastIndex(
                (one, place) =>
                    place < at &&
                    one.trim() !== '' &&
                    !commented(one) &&
                    columnOf(one) < columnOf(line),
            );
            found.set(line, owner === -1 ? '' : ownerAt(lines, owner));
        }
    }
    return found;
}

// value: the comments of a document that are lost or speak of something else once it is changed. One above a dropped
// item stays where it is, above what was already there. One that belongs to an item speaks of nothing below it.
export function moved(raw: string, changed: string, change: Change): readonly string[] {
    const [before, now] = [linesOf(raw), above(linesOf(changed))];
    const stood = new Set(before.map((_, at) => blockAt(before, at)));
    const [list, owners] = ['tools:', ownersOf(raw)];
    const free = [...above(before)].filter(
        ([comment]) => !now.has(comment) || !/\S \S/u.test(owners.get(comment) ?? ''),
    );
    return free.flatMap(([comment, was]) => {
        const is = now.get(comment);
        const same = is === was || (was.startsWith(list) && is?.startsWith(list) === true);
        const known = is !== undefined && (is === '' || stood.has(is));
        const left = change.does === 'drop' && was.includes(change.item) && known;
        return same || left ? [] : [`${comment}: ${was} -> ${is ?? 'lost'}`];
    });
}
