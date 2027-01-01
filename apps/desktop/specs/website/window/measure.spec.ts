import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { differing } from './__setup__/compared.ts';
import { browserOf, closed, shown } from './__setup__/drawn.ts';
import { opened, outlined } from './__setup__/kept.ts';
import { builtAt, measured, recorded } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

const CASES = STATES.flatMap((state) =>
    (['cr', 'wk'] as const).flatMap((engine) =>
        state.widths.map((width) => ({
            engine,
            name: `${state.lot} ${state.id} ${engine} ${String(width)}`,
            state,
            width,
        })),
    ),
);

afterAll(closed);

describe('measure', () => {
    test('every state is named once in its lot, and every decided difference says why', () => {
        // Given - every state of every lot
        const names = STATES.map((state) => `${state.lot}/${state.id}`);

        // Then - no name is taken twice, and no decided difference is left without its reason
        expect(names).toHaveLength(new Set(names).size);
        expect(
            STATES.flatMap((state) =>
                state.decided.filter(([, reason]) => reason.trim() === '').map(([part]) => part),
            ),
        ).toStrictEqual([]);
    });

    test.each(CASES)('$name is drawn where the demo draws it', async ({ engine, state, width }) => {
        // Given - the state drawn by the proof build, in the frame its reference was recorded in
        const { page } = await opened(await browserOf(engine), width);
        await builtAt(page, website.origin, state);
        // invariant: on a phone the machine's tab bar shows its selection after measuring the labels.
        if (state.lot === 'machine' && width === 390) {
            await shown(page, '.sp-tabs [aria-selected=true]');
        }
        const drawn = await measured(page, state.parts, 'built', state.over);
        const reference = recorded(state, engine, width);
        const rows = differing(state, reference, drawn);
        if (rows.length > 0) {
            await outlined(page, rows, { drawn, reference });
        }

        // Then - no part of it differs from the reference but by a difference that was decided
        expect(rows).toStrictEqual([]);
    });
});
