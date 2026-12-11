import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Operation } from '../../../../application/operations/state.ts';
import { Named } from '../engine-line.ts';
import { elapsedSaid, Progress } from '../progress.tsx';

// value: the window of the release's app, which every part of the window is drawn in.
const inWindow = component.wrap((ui) => createElement(Named.Provider, { value: 'Spwn' }, ui));

const FETCH: Operation = {
    by: 'owner',
    call: 'images.update',
    cancellable: true,
    id: '0f',
    label: 'Fetching ubuntu',
    started: 0,
    state: 'running',
    steps: [{ name: 'fetch ubuntu', state: 'running' }],
    target: { kind: 'image', name: 'ubuntu' },
};

async function drawn(operation: Operation): Promise<string> {
    const result = await inWindow.render(createElement(Progress, { operation }));
    return result.html.text;
}

describe('progress', () => {
    // invariant: progress is never faked (LONG-ACTIONS section 7, test 5): a step with no measure draws a bar with no
    // invariant: value, and a measure draws its own share and nothing else.
    test('a step with no measure draws no aria-valuenow, and bytes 1 of 4 draw 25', async () => {
        // Given - the same fetch with no measure, with bytes 1 of 4, and with the percent tart printed
        const bare = await drawn(FETCH);
        const bytes = await drawn({
            ...FETCH,
            steps: [
                { measure: { done: 1, kind: 'bytes', total: 4 }, name: 'copy', state: 'running' },
            ],
        });
        const percent = await drawn({
            ...FETCH,
            steps: [
                { measure: { kind: 'percent', value: 63 }, name: 'fetch ubuntu', state: 'running' },
            ],
        });

        // Then - no value without a measure, 25 for the bytes, 63 for the percent
        expect([
            bare.includes('role="progressbar"'),
            bare.includes('aria-valuenow'),
            /aria-valuenow="25"/u.test(bytes),
            /aria-valuenow="63"/u.test(percent),
        ]).toStrictEqual([true, false, true, true]);
    });

    test('a measure of a step that is not running is drawn as no share of the one running', async () => {
        // Given - a fetch whose done step holds a measure, and whose running step holds none
        const html = await drawn({
            ...FETCH,
            steps: [
                { measure: { kind: 'percent', value: 100 }, name: 'fetch ubuntu', state: 'done' },
                { name: 'make web', state: 'running' },
            ],
        });

        // Then - the bar has no value, and the steps are listed in their order with where each stands
        expect(html).not.toContain('aria-valuenow');
        expect(['fetch ubuntu', 'Step 2 of 2'].filter((one) => !html.includes(one))).toStrictEqual(
            [],
        );
    });

    test('an operation that ended draws no bar, and says how it ended in words', async () => {
        // Given - a fetch interrupted by a restart, and one that failed
        const interrupted = await drawn({ ...FETCH, ended: 10, state: 'interrupted' });
        const failed = await drawn({
            ...FETCH,
            ended: 10,
            failure: 'image.fetch',
            state: 'failed',
        });

        // Then - no bar, its words, never the raw code
        expect([
            interrupted.includes('progressbar'),
            interrupted.includes('Stopped when Spwn restarted'),
            failed.includes('It failed'),
            failed.includes('image.fetch'),
        ]).toStrictEqual([false, true, true, false]);
    });

    test('the time run is said in seconds, then in minutes and seconds', () => {
        // Given - no time, twelve seconds and a bit, two minutes and five seconds
        const times = [0, 12_400, 125_000];

        // Then - each in words, never a fraction
        expect(times.map((ms) => elapsedSaid(ms))).toStrictEqual(['0 s', '12 s', '2 min 5 s']);
    });
});
