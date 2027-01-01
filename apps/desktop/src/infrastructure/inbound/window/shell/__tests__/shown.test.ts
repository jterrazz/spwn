import { describe, expect, test } from 'vitest';

import { shownOf } from '../shown.ts';
import type { TreeMachine } from '../view.ts';

const one = (id: string, tone: TreeMachine['tone'], by?: string): TreeMachine => ({
    icon: 'code',
    id,
    name: id,
    tone,
    word: 'Running',
    ...(by === undefined ? {} : { maker: { creation: `${by}@1`, id: by, name: by } }),
});

// value: dev made tests, which made linux and macos; books is apart.
const TREE = (linux: TreeMachine['tone'], macos: TreeMachine['tone'] = 'off') => [
    one('dev', 'ok'),
    one('tests', 'ok', 'dev'),
    one('linux', linux, 'tests'),
    one('macos', macos, 'tests'),
    one('books', 'off'),
];

describe('shown', () => {
    test('a folded machine hides all that is under it, counts it, and no other', () => {
        // Given - the first folded
        const rows = shownOf(TREE('ok'), { dev: true });

        // Then - it says three, however deep, and the one apart stays
        expect(rows.map(({ folded, hidden, item }) => [item.id, folded, hidden])).toStrictEqual([
            ['dev', true, 3],
            ['books', false, 0],
        ]);
        expect(rows[0]).not.toHaveProperty('asks');
    });

    test.each([
        ['warn', 'off', 'warn'],
        ['warn', 'bad', 'bad'],
    ] as const)('a folded machine has the worst mark under it: %s and %s', (linux, macos, asks) => {
        // Given - two that need the owner two levels under a folded one
        const rows = shownOf(TREE(linux, macos), { dev: true });

        // Then - the folded one says it, and keeps its own state
        expect(rows[0]).toMatchObject({ asks, item: { tone: 'ok' } });
    });

    test('an open machine has its own mark alone, and a fold in a folded one waits inside it', () => {
        // Given - one that needs its owner, the middle folded, then both
        const open = shownOf(TREE('warn'), { tests: true });
        const both = shownOf(TREE('warn'), { dev: true, tests: true });

        // Then - the nearest folded one says it
        expect(open.map(({ asks, item }) => [item.id, asks])).toStrictEqual([
            ['dev', undefined],
            ['tests', 'warn'],
            ['books', undefined],
        ]);
        expect(both.map(({ item }) => item.id)).toStrictEqual(['dev', 'books']);
    });

    test('a fold kept for a machine that made nothing any more hides nothing', () => {
        // Given - a folded one with nothing under it
        const rows = shownOf([one('dev', 'ok'), one('books', 'off')], { dev: true });

        // Then - it is drawn open
        expect(rows.map(({ folded }) => folded)).toStrictEqual([false, false]);
    });
});
