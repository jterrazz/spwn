import { describe, expect, test } from 'vitest';

import { operationOf } from '../operation.ts';

// value: an operation as the engine writes it on the wire (packages/core/engine/engine/contract/operations.ts).
const WIRED =
    '{"by":"owner","call":"images.update","cancellable":true,"id":"0f","label":"Fetching ubuntu","started":5,"state":"running","steps":[{"measure":{"kind":"percent","size":3100000000,"value":4},"name":"fetch ubuntu","state":"running"}],"target":{"kind":"image","name":"ubuntu"},"extra":1}';

// value: the steps of a sign-in that shows a page, as the window reads them, by the address it holds.
const shownAt = (address: string) =>
    operationOf({
        by: 'owner',
        call: 'accounts.sign-in',
        cancellable: true,
        id: '0d',
        label: 'Signing in on dev',
        started: 5,
        state: 'running',
        steps: [{ name: 'wait', shown: { address, code: 'WDJB-MJHT' }, state: 'running' }],
        target: { kind: 'machine', name: 'dev' },
    })?.steps;

describe('operation', () => {
    test('an operation is read from the wire field by field, a field it does not know passed over', () => {
        // Given - the engine's line of a fetch at 4 %
        const line: unknown = JSON.parse(WIRED);

        // Then - read whole, its measure with it
        expect(operationOf(line)).toStrictEqual({
            by: 'owner',
            call: 'images.update',
            cancellable: true,
            id: '0f',
            label: 'Fetching ubuntu',
            started: 5,
            state: 'running',
            steps: [
                {
                    measure: { kind: 'percent', size: 3_100_000_000, value: 4 },
                    name: 'fetch ubuntu',
                    state: 'running',
                },
            ],
            target: { kind: 'image', name: 'ubuntu' },
        });
    });

    test('what a step shows is read with its code, and an address that is not of the web over https is dropped', () => {
        // Given - the step of a sign-in that shows a page, by the address it holds
        const [page, code] = ['https://github.com/login/device', 'WDJB-MJHT'];

        // Then - the page and its code, or neither
        expect(shownAt(page)).toStrictEqual([
            {
                name: 'wait',
                shown: { address: page, code },
                state: 'running',
            },
        ]);
        expect(
            ['http://github.com/login/device', 'file:///etc/passwd', 'no address'].map(shownAt),
        ).toStrictEqual(Array.from({ length: 3 }, () => [{ name: 'wait', state: 'running' }]));
    });

    test("a failed operation is read with the engine's words of its failure, in the window's words", () => {
        // Given - the engine's line of a make that failed, its failure's code and words
        const line = {
            by: 'owner',
            call: 'machines.create',
            cancellable: true,
            ended: 9,
            failure: 'machine.no-image',
            id: '0e',
            label: 'Making dev',
            said: 'no image of that name: pass `--image` again: ubuntu-24.04',
            started: 5,
            state: 'failed',
            steps: [],
            target: { kind: 'machine', name: 'dev' },
        };

        // Then - its words are kept, the flag named as the window says it
        expect(operationOf(line)?.said).toBe(
            'no image of that name: pass the image again: ubuntu-24.04',
        );
    });

    test('a line that lacks what an operation must hold is none, and a measure it cannot read is left out', () => {
        // Given - the fetch read back, then broken field by field
        const whole: unknown = JSON.parse(WIRED);
        const fetch = typeof whole === 'object' && whole !== null ? whole : {};

        // When - each broken one is read
        const read = [
            { id: '0f' },
            { ...fetch, steps: [{ name: 1 }] },
            { ...fetch, target: { kind: 'image' } },
            { ...fetch, started: '5' },
            {
                ...fetch,
                steps: [{ measure: { kind: 'guess', value: 50 }, name: 'make', state: 'running' }],
            },
        ].map((one) => operationOf(one));

        // Then - four are no operation, and the guessed measure is not read
        expect(read.slice(0, 4)).toStrictEqual([undefined, undefined, undefined, undefined]);
        expect(read[4]?.steps).toStrictEqual([{ name: 'make', state: 'running' }]);
    });
});
