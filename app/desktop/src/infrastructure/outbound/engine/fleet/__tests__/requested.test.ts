import { describe, expect, test } from 'vitest';

import type { Answer } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { requestOf } from '../requested.ts';

const MARK = 'doubt:0123456789abcdef';

// value: what is sent for an act on the image macos whose question showed that mark.
function sent(name: string, answer: Answer) {
    const shown = { doubt: true, mark: MARK, name: 'macos' } as const;
    const call: Call = { inputs: { image: 'macos' }, name, shown, unproved: true };
    const asking = {
        call: name,
        input: { image: 'macos' },
        said: 'macos',
        target: 'macos',
        word: 'typed',
    } as const;
    return requestOf(call, asking, { answer, away: undefined, shown: undefined });
}

describe('requested', () => {
    test.each(['images.delete', 'images.update'])(
        '%s answers a doubt by the name typed and the mark shown, never by an input',
        (name) => {
            // Given - the name typed under the doubt
            const request = sent(name, { kind: 'typed', name: 'macos' });

            // Then - the word holds the answer, and the input nothing of it
            expect(request).toMatchObject({
                input: { image: 'macos' },
                word: { seen: MARK, target: 'macos', typed: 'macos' },
            });
            expect(request.input).not.toHaveProperty('unproved');
        },
    );

    test('a plain yes carries no mark', () => {
        // Given - an answer with no name typed
        const { word } = sent('images.update', { kind: 'yes' });

        // Then - nothing says a doubt was answered
        expect(word).not.toHaveProperty('seen');
    });
});
