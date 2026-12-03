import { forgetRoot } from '@spwn/core/engine/engine';

import { forgetting } from '../forgetting.ts';

describe('forgetting', () => {
    test('the start runs no sudo while no plan runs on This Mac, and gives the rights back once when it is handed how', async () => {
        // Given - what the engine hands its start today, and a way to give the rights back that counts its runs
        const runs: string[] = [];
        const counted = async (kernel: string): Promise<void> => {
            runs.push(kernel);
            await Promise.resolve();
        };

        // When - the start gives the rights back with each
        const today = await forgetting(forgetRoot, 'kernel');
        const handed = await forgetting(counted, 'kernel');

        // Then - nothing runs with what the engine hands today; once with a way handed
        expect([today, handed, runs]).toStrictEqual([false, true, ['kernel']]);
    });
});
