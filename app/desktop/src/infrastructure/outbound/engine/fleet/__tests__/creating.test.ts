import { describe, expect, test } from 'vitest';

import { engine } from '../../../../../application/fleet/__tests__/engine.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { creating } from '../creating.ts';

const here = engine.devices.find((one) => one.local);
const words = ['a'.repeat(32), 'b'.repeat(32)];
const inputs = {
    count: '2',
    from: '@spwn/developer',
    name: 'Lab',
    names: ['Lab', 'Lab 2'],
    on: here?.id ?? '',
    presses: words,
    preview: 'sha256:seen',
};

function asked(more: Call['inputs']) {
    const call: Call = { name: 'machines.create', inputs: { ...inputs, ...more } };
    return creating(call, { devices: engine.devices }, ({ inputs: given }, keys) =>
        Object.keys(given).every((key) => keys.includes(key)),
    );
}

describe('creating', () => {
    test('each computer of a press is created with its own word', () => {
        // Given - two computers of one preview
        const made = asked({});

        // Then - each carries the preview and the word at its place
        expect(made?.map((one) => one.input)).toMatchObject(
            words.map((press) => ({ press, preview: 'sha256:seen' })),
        );
    });

    test.each([
        ['one word given twice', { presses: [words[0] ?? '', words[0] ?? ''] }],
        ['a word missing', { presses: words.slice(1) }],
        ['an image typed beside the preview', { image: 'debian' }],
    ])('%s is never asked', (_, more) => {
        // Then - no creation leaves with a preview it cannot be held to
        expect(asked(more)).toBeUndefined();
    });
});
