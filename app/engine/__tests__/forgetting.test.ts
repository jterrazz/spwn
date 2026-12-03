import { forgetRoot } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';

import { forgetting } from '../forgetting.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

describe('forgetting', () => {
    test('the start runs no sudo while no plan runs on This Mac, and gives the rights back once when it is handed how', async () => {
        // Given - what the engine hands its start today, and a way to give the rights back that counts its runs
        const runs: (typeof kernel)[] = [];
        const counted = async (given: typeof kernel): Promise<void> => {
            runs.push(given);
            await Promise.resolve();
        };

        // When - the start gives the rights back with each
        const today = await forgetting(forgetRoot, kernel);
        const handed = await forgetting(counted, kernel);

        // Then - nothing runs with what the engine hands today; once with a way handed
        expect([today, handed, runs.length]).toStrictEqual([false, true, 1]);
    });
});
