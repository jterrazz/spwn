import { hold } from '../../../../../kernel/secret/value.ts';
import { reachOf } from '../reach.ts';

const input = hold('', new TextEncoder().encode('7391'));

const nothing = async (): Promise<never> => await Promise.reject(new Error('reaches nothing'));

// value: what one engine reaches with, by the randomness it is handed.
function engineOf(random?: (count: number) => Uint8Array): ReturnType<typeof reachOf> {
    const clock = { now: () => new Date(0) };
    return reachOf({ random }, clock, { follow: nothing, vault: () => ({ started: nothing }) }, {});
}

describe('reach', () => {
    test('an engine marks an input alike until it ends, and the next one otherwise', () => {
        // Given - the randomness of a system, which never answers the same twice
        let drawn = 0;
        const random = (count: number): Uint8Array => {
            drawn += 1;
            return new Uint8Array(count).fill(drawn);
        };

        // When - an engine marks one input twice, then the next one does
        const [first, second] = [engineOf(random), engineOf(random)];
        const marks = [first.mark(input), first.mark(input), second.mark(input)];

        // Then - one key an engine, drawn once
        expect([marks[0] === marks[1], marks[0] === marks[2], drawn]).toStrictEqual([
            true,
            false,
            2,
        ]);
    });

    test('an engine handed no randomness marks no private input, rather than by a sum anyone can take', () => {
        // Given - an engine composed with none
        const { mark } = engineOf();

        // Then - it refuses
        expect(() => mark(input)).toThrow('marks no private input');
    });
});
