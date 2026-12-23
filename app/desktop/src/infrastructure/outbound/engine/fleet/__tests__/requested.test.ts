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

    test.each([
        ['settings.set', 'dev', {}],
        ['rules.choose', '', { machine: 'dev' }],
    ])('%s leaves with the mark its machine had, and no other', (name, target, input) => {
        // Given - the marks of two machines, and an act on one of them
        const call: Call = { inputs: {}, marks: { bench: 'b', dev: 'd' }, name };
        const asking = { call: name, input, said: 'dev', target, word: 'yes' } as const;
        const given = { answer: { kind: 'yes' }, away: undefined, shown: undefined } as const;

        // Then - its own beside the yes, and none on a machine that has none
        expect(requestOf(call, asking, given).word).toMatchObject({ confirmed: true, seen: 'd' });
        const other = requestOf({ ...call, marks: { bench: 'b' } }, asking, given);
        expect(other.word).not.toHaveProperty('seen');
    });
});
