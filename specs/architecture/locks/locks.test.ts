import { idOf, pinned } from '@spwn/core';
import { join } from 'node:path';

import { holds, keyed, turn, turned } from '../../../app/engine/held.ts';
import type { Key } from '../../../app/engine/held.ts';
import { declaredIn } from '../__setup__/declared/declared.ts';

// value: one row of the resource table: what is written, the keys that cover it, and every call that writes it.
type Resource = {
    readonly covers: readonly string[];
    readonly name: string;
    readonly writers: readonly string[];
};

const root = join(import.meta.dir, '..', '..', '..');

async function resources(): Promise<readonly Resource[]> {
    const text = await Bun.file(join(import.meta.dir, 'resources.txt')).text();
    return text
        .split('\n')
        .filter((line) => line.trim() !== '' && !line.startsWith('#'))
        .map((line) => {
            const [name = '', keys = '', writers = ''] = line.split('|').map((cell) => cell.trim());
            return {
                covers: keys.split(/\s+/u),
                name,
                writers: writers.split(/\s+/u).filter((word) => word !== ''),
            };
        });
}

// value: the input every act of the table is read with: the image a pinned one, and a make whose id is that image's.
const image = pinned[0] ?? '';
const sample = { image, machine: image, machinefile: '', name: image };

// value: the engine's lock table, over the core's own names.
const table = holds({ idOf, pinned });

// invariant: a writer covers a resource when it takes one of the keys the row names: the guest of the sample's image
// in any way, or the image store exclusive where the row says `images!`.
function covers(keys: readonly Key[], row: Resource): boolean {
    return row.covers.some((cover) =>
        keys.some((key) =>
            cover === 'guest'
                ? key.name === `guest:${image}`
                : cover.endsWith('!')
                  ? key.name === cover.slice(0, -1) && !key.shared
                  : key.name === cover,
        ),
    );
}

function narrowed(name: string): boolean {
    return !table(name, sample).some((key) => key.name === turn);
}

// invariant: the lock table's structural promises (LONG-ACTIONS section 7 test 7, as JUDGEMENT-2026-12-05 section 1.4
// amends it): every act the program declares has its row, the table names no call that is not an act, an act narrowed
// out of the turn writes only resources of the table, and every other writer of each takes a key that covers it.
describe('locks', () => {
    test('every act the contracts declare has a row of the lock table, and the table names no call that is not an act', async () => {
        // Given - every call the contracts declare, and the table's rows
        const declared = await declaredIn(root);
        const acts = declared.filter((call) => call.mark !== 'reads').map((call) => call.name);
        const rows = [...turned, ...keyed];

        // Then - the two lists are one, each name once
        expect({
            rowless: acts.filter((name) => !rows.includes(name)),
            twice: rows.filter((name, at) => rows.indexOf(name) !== at),
            unknown: rows.filter((name) => !acts.includes(name)),
        }).toStrictEqual({ rowless: [], twice: [], unknown: [] });
    });

    test('an act narrowed out of the turn writes resources of the table alone, and every writer of each covers it', async () => {
        // Given - the resource table, and the acts the table narrows
        const listed = await resources();
        const narrow = [...turned, ...keyed].filter((name) => narrowed(name));

        // Then - each narrowed act is a writer of the table, and each writer of its resources takes a covering key
        expect({
            narrow,
            unlisted: narrow.filter((name) => !listed.some((row) => row.writers.includes(name))),
            uncovered: listed
                .filter((row) => row.writers.some((name) => narrow.includes(name)))
                .flatMap((row) =>
                    row.writers
                        .filter((name) => !covers(table(name, sample), row))
                        .map((name) => `${row.name}: ${name}`),
                ),
        }).toStrictEqual({
            narrow: ['images.update', 'operations.cancel'],
            uncovered: [],
            unlisted: [],
        });
    });

    // invariant: a make derives `<id>-2` and on when its id is held, so no pinned image may be named as such an id, or a
    // make could take a guest's name a fetch holds under a key it never names.
    test('no image this build pins is named as an id a clash derives', () => {
        // Given - the images this build pins

        // Then - none ends as a clash's number does
        expect(pinned.filter((name) => /-\d+$/u.test(name) || name === '')).toStrictEqual([]);
    });
});
