import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { accounts } from '@spwn/extensions/accounts';

import { list } from '../../../internal/application/signins.ts';

describe('reported', () => {
    test.each([
        ['ENEEDAUTH', 'signed-out'],
        ['E401', 'expired'],
        ['ECONNREFUSED', 'unread'],
    ])('npm reports %s on stderr', async (code, state) => {
        // Given - a local command with separate stdout and stderr
        const machine = newMachine('This Mac', accounts());
        const result = await list(
            background(),
            Object.assign(machine, {
                run: async () =>
                    await Promise.resolve({
                        exit: 1,
                        output: '',
                        errors: `npm error code ${code}\nprivate diagnostic`,
                    }),
            }),
            { service: null },
        );

        // Then - only the state is reported
        expect(result.signins.find((one) => one.provider === 'npm')?.state).toBe(state);
        expect(JSON.stringify(result)).not.toContain('private diagnostic');
    });
});
