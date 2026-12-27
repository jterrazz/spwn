import { describe, expect, test } from 'vitest';

import { colouring } from '../coloured.ts';
import type { Listed } from '../listed.ts';

const machine = (id: string, ephemeral = false): Listed => ({
    ephemeral,
    id,
    name: id,
    state: 'running',
});
const machines = (ids: readonly string[]) => ids.map((id) => machine(id));

const NAMES = ['books', 'charts', 'dev', 'ios-build', 'nightly', 'support'];

// value: what a window keeps between two openings, starting from `held`, with how many times it was written.
function stored(held: Readonly<Record<string, string>> = {}) {
    let kept = held;
    let written = 0;
    return {
        keep: (colours: Readonly<Record<string, string>>) => {
            kept = colours;
            written += 1;
        },
        kept: () => kept,
        written: () => written,
    };
}

describe('coloured', () => {
    test('gives six machines six colours, and the same ones again at the next opening', () => {
        // Given - six machines in a window, then the window opened again over what it kept
        const store = stored();
        const first = colouring(store)(machines(NAMES));
        const again = colouring(store)(machines(NAMES));

        // Then - all different, none moved, and nothing written twice
        expect(new Set(first.values()).size).toBe(6);
        expect([...again]).toStrictEqual([...first]);
        expect(store.written()).toBe(1);
    });

    test('repaints nobody when a machine is deleted, made or listed elsewhere, at this opening or the next', () => {
        // Given - six machines, one deleted, then two made, one of them first in the list
        const store = stored();
        const before = colouring(store)(machines(NAMES));
        const left = NAMES.filter((id) => id !== 'charts');
        const made = colouring(store)(machines(['a-new-one', ...left, 'zoo']));
        const deleted = colouring(store)(machines(left));

        // Then - each that stays is drawn as before
        const kept = left.map((id) => before.get(id));
        expect(left.map((id) => deleted.get(id))).toStrictEqual(kept);
        expect(left.map((id) => made.get(id))).toStrictEqual(kept);
        expect(made.get('a-new-one')).toBe(before.get('charts'));
    });

    test('gives a new machine the least used colour that neither neighbour has', () => {
        // Given - six machines with a colour each, the two at the ends of the list first in the palette
        const coloured = colouring();
        const before = coloured(machines(NAMES));
        const after = coloured(machines(['books', 'between', ...NAMES.slice(1)]));

        // Then - the first colour of the palette its neighbours do not have
        expect([before.get('books'), before.get('charts')]).toStrictEqual(['--k1', '--k2']);
        expect(after.get('between')).toBe('--k3');
    });

    test('remembers a machine the list misses for a moment, and draws a throwaway after those that are kept', () => {
        // Given - a window that keeps nothing outside itself, a list that comes back short, and a throwaway listed first
        const coloured = colouring({ keep: () => undefined, kept: () => ({}) });
        const before = coloured(machines(NAMES));
        coloured([]);
        const after = coloured([machine('a-try', true), ...machines(NAMES)]);

        // Then - each in its own colour again
        expect(NAMES.map((id) => after.get(id))).toStrictEqual(NAMES.map((id) => before.get(id)));
        expect(after.get('a-try')).toBe('--k1');
    });

    test('chooses again the same way when what was kept is lost, and reads past a colour it does not know', () => {
        // Given - a window that kept its colours, one that lost them, and one holding a colour of no palette
        const store = stored();
        const first = [...colouring(store)(machines(NAMES))];
        const lost = [...colouring(stored())(machines(NAMES))];
        const strange = colouring(stored({ books: 'red', charts: '--k5' }))(machines(NAMES));

        // Then - the same colours, and the strange one replaced
        expect(lost).toStrictEqual(first);
        expect([strange.get('books'), strange.get('charts')]).toStrictEqual(['--k1', '--k5']);
    });

    test('forgets the machines gone the longest past sixty-four, and never one that is listed', () => {
        // Given - seventy machines seen one after the other, beside one always there
        const store = stored();
        const coloured = colouring(store);
        for (let at = 0; at < 70; at += 1) {
            coloured(machines(['dev', `try-${String(at)}`]));
        }
        const ids = Object.keys(store.kept());

        // Then - the one that stayed and the last ones seen
        expect(ids).toHaveLength(64);
        expect([ids.includes('dev'), ids.includes('try-0'), ids.includes('try-69')]).toStrictEqual([
            true,
            false,
            true,
        ]);
    });

    test('two that run in one colour are parted, and each keeps its own from one opening to the next', () => {
        // Given - a window that kept one colour for two machines, both running
        const store = stored({ 'tour-book': '--k5', 'tour-h2': '--k5' });
        const both = machines(['tour-book', 'tour-h2']);
        const first = colouring(store)(both);
        const again = colouring(store)(both);

        // Then - the first keeps its own, the other has another, and neither moves again
        expect([first.get('tour-book'), first.get('tour-h2')]).toStrictEqual(['--k5', '--k1']);
        expect([...again]).toStrictEqual([...first]);
        expect(store.written()).toBe(1);
    });
});
