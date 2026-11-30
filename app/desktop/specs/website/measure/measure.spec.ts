import { describe, expect, test } from 'vitest';

import { STATES } from '../__setup__/states.ts';
import type { State } from '../__setup__/states.ts';
import { website } from '../website.specification.ts';
import { built, differing, recorded, started } from './__setup__/probe.ts';
import type { Engine } from './__setup__/probe.ts';

const CASES = STATES.flatMap((state) =>
    (['cr', 'wk'] as const).map((engine) => ({
        engine,
        name: `${state.number} ${state.id}`,
        state,
    })),
);

async function off(state: State, engine: Engine): Promise<string[]> {
    const { url } = await website.visit('/proof.html');
    const reference = recorded(state, engine);
    const browser = await started(engine);
    try {
        const drawn = await built(browser, new URL(url).origin, { size: reference.size, state });
        return differing(state, reference, drawn);
    } finally {
        await browser.close();
    }
}

describe('measure', () => {
    test.each(CASES)(
        'state $name in $engine is drawn where the reference draws it',
        async ({ engine, state }) => {
            // Given - the state drawn by the proof, in the frame the reference was recorded in
            const rows = await off(state, engine);

            // Then - no part of it differs from the reference but by a difference that was decided
            expect(rows).toStrictEqual([]);
        },
    );
});
