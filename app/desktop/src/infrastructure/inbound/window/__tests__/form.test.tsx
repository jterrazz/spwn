import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Engine, Staged, Stages } from '../../../../application/gateway/engine.ts';
import type { Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { desk } from '../desk.ts';
import { Desktop } from '../desktop.tsx';

const work = working((error) => {
    throw error;
});

const shell: Shell = {
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

// value: an engine that reads every page as absent, and says the stage it is handed to whoever follows its stages.
function staging(stage: Staged | undefined): Engine & Stages {
    return {
        act: async () => await Promise.resolve({ says: 'done', state: 'done' as const }),
        follow: () => () => undefined,
        list: (heard) => {
            heard([]);
            return () => undefined;
        },
        navigate: () => () => undefined,
        plan: async () => await Promise.resolve({ state: 'refused' as const, why: 'no plan' }),
        read: (_page, _asked, heard) => {
            heard({ state: 'absent' });
            return () => undefined;
        },
        stages: (heard) => {
            heard(stage);
            return () => undefined;
        },
    };
}

async function drawnOf(stage: Staged | undefined): Promise<string> {
    const held = desk(staging(stage), shell, work);
    const result = await component.render(
        createElement(Desktop, { held, question: () => undefined, shell }),
    );
    return result.html.text;
}

describe('form', () => {
    // invariant: while New machine fetches the image it is made of, its sheet says the two steps, which one runs and
    // which waits or is done, in words alone: no bar, no share, nothing the engine did not say (plan amendment 146,
    // GUI-A3 (1)).
    test('new machine says its image is fetched first, then that the machine is made, step by step', async () => {
        // Given - the two stages of New machine dev of macos, and none
        const fetching = await drawnOf({ image: 'macos', machine: 'dev', step: 'fetch' });
        const making = await drawnOf({ image: 'macos', machine: 'dev', step: 'make' });
        const none = await drawnOf(undefined);

        // Then - the sheet of New machine with its steps as they stand, and no sheet with no stage
        expect(
            [
                'New machine dev',
                'Step 1 of 2: fetching macos, which this Mac does not hold.',
                'Fetch macos · running',
                'Make dev of macos · waits',
            ].filter((one) => !fetching.includes(one)),
        ).toStrictEqual([]);
        expect(
            [
                'Step 2 of 2: making dev of macos.',
                'Fetch macos · done',
                'Make dev of macos · running',
            ].filter((one) => !making.includes(one)),
        ).toStrictEqual([]);
        expect([
            fetching.includes('role="progressbar"'),
            none.includes('New machine'),
        ]).toStrictEqual([false, false]);
    });
});
