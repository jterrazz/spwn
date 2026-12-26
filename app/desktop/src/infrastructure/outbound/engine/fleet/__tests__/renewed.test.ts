import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../../application/fleet/read.ts';
import { actsOf } from '../../watched.ts';
import { renewed } from '../renewed.ts';
import { clock, heard, holding } from './bench.ts';

type Told = (read: Read<string>) => void;

// value: a read asked again after each act, each asking held until the proof answers it.
function asking() {
    const asked: Told[] = [];
    const acts = actsOf();
    const link = { acts, timer: clock(), transport: holding().transport };
    const reads = heard(
        renewed<string>(link, (told) => {
            asked.push(told);
            told({ kind: 'waiting' });
            return () => undefined;
        }),
    );
    return { acts, asked, reads };
}

const read = (value: string): Read<string> => ({ at: 1, kept: false, kind: 'read', value });

describe('renewed', () => {
    test('an answer stays drawn, as old as it is, while the next one is read after an act', () => {
        // Given - an answer
        const { acts, asked, reads } = asking();
        asked[0]?.(read('first'));

        // When - an act is answered, then what it changed is read
        acts.answered('machines.restart');
        asked[1]?.(read('second'));

        // Then - it never waited with nothing to draw
        expect(asked).toHaveLength(2);
        expect(reads).toStrictEqual([
            { kind: 'waiting' },
            read('first'),
            { ...read('first'), kept: true },
            read('second'),
        ]);
    });

    test('a read that fails after an act replaces the answer before it', () => {
        // Given - an answer
        const { acts, asked, reads } = asking();
        asked[0]?.(read('first'));

        // When - the read after an act fails, then another act has it read again
        acts.answered();
        asked[1]?.({ kind: 'unread', said: 'no' });
        acts.answered();

        // Then - the failure is said, and nothing old comes back
        expect(reads.slice(-2)).toStrictEqual([
            { kind: 'unread', said: 'no' },
            { kind: 'waiting' },
        ]);
    });
});
