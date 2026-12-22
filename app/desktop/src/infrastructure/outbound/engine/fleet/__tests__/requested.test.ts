import { describe, expect, test } from 'vitest';

import type { Call } from '../../../../../application/fleet/model.ts';
import { requestOf } from '../requested.ts';

// value: what is sent for a call about the image macos, whose question was answered by that name.
const sent = (name: string) => {
    const call: Call = { inputs: { image: 'macos' }, name, unproved: true };
    const asking = {
        call: name,
        input: {},
        said: 'macos',
        target: 'macos',
        word: 'typed',
    } as const;
    const answer = { kind: 'typed', name: 'macos' } as const;
    return requestOf(call, asking, { answer, away: undefined, shown: undefined }).input;
};

describe('requested', () => {
    test('the answer to a doubt leaves with the two acts on an image, and with no other', () => {
        // Given - the same answer under three acts
        const inputs = ['images.delete', 'images.update', 'machines.create'].map(sent);

        // Then - the third one never carries it
        expect(inputs).toStrictEqual([{ unproved: 'macos' }, { unproved: 'macos' }, {}]);
    });
});
