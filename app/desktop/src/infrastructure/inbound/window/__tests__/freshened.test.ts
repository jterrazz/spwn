import { describe, expect, test } from 'vitest';

import type { Freshened } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import { freshening } from '../freshened.ts';

function thrown(error: unknown): never {
    throw error;
}

describe('freshened', () => {
    test('the yes is handed to the shell once, and what it became told back; a shell that sets nothing aside offers none', async () => {
        // Given - a shell that sets the memory aside and counts each yes, and one that sets nothing aside
        const work = working(thrown);
        let asked = 0;
        const told: Freshened[] = [];
        const fresh = async (): Promise<Freshened> => {
            asked += 1;
            return await Promise.resolve({
                aside: 'memory.db.shape-7.20251206T101500Z.bak',
                state: 'aside',
            });
        };

        // When - the yes is given through the first
        freshening(
            fresh,
            work,
        )?.((done) => {
            told.push(done);
        });
        await work.settled();

        // Then - one yes, its answer told, and none offered by the second
        expect([asked, told, freshening(undefined, work)]).toStrictEqual([
            1,
            [{ aside: 'memory.db.shape-7.20251206T101500Z.bak', state: 'aside' }],
            undefined,
        ]);
    });
});
