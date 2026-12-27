import { createHash } from 'node:crypto';

import { markedBy } from '../mark.ts';
import { hold, known } from '../value.ts';

const text = '7391';
const said = new TextEncoder().encode(text);
const longer = new TextEncoder().encode(`${text}2`);
const sum = createHash('sha256').update(text).digest('hex');
const [one, other] = [1, 2].map((byte) => markedBy(() => new Uint8Array(32).fill(byte)));

describe('mark', () => {
    test('two secrets share a mark when their bytes are the same, and no one takes it without the key', () => {
        // Given - a short secret held twice, and another

        // Then - alike only for the same bytes under one key, never the plain sum
        const [mark, twin] = [said, said].map((bytes) => one?.(hold('', bytes)));
        expect(mark).toHaveLength(sum.length);
        expect(twin).toBe(mark);
        expect([sum, one?.(hold('', longer)), other?.(hold('', said))]).not.toContain(mark);
    });

    test('an input a person is shown whole is marked by its sum, whatever the key, and none has no mark', () => {
        // Given - the same text as an input that is no secret, and no input

        // Then - the sum anyone can take, and no key is drawn for either
        const keyless = markedBy(() => {
            throw new Error('a key was drawn');
        });
        expect([keyless(known(said)), keyless(hold('', undefined))]).toStrictEqual([sum, '']);
    });
});
