import { settled } from '@spwn/test/double';

import { bigWorld, plannedBy } from '../../../__tests__/plugin/budget/big.ts';

// value: a machine whose connection is lost at its first question of the kind given, and the questions of that kind
// it was asked, the lost ones too.
function cut(of: RegExp) {
    const big = bigWorld();
    const { run } = big.dev;
    const asked: string[] = [];
    Object.defineProperty(big.dev, 'run', {
        value: async (...given: Parameters<typeof run>) => {
            const line = given.slice(1).map(String).join(' ');
            if (asked.length > 0 || of.test(line)) {
                asked.push(line);
                throw new Error('the connection was lost');
            }
            return await run(...given);
        },
    });
    return { asked, big };
}

// invariant: a plan that can read no more of a manager stops there and says why, once.
describe('stopped', () => {
    afterEach(settled);

    test.each([
        ['tools asked one at a time', / latest /u, 'mise'],
        ['packages asked together', /apt-cache /u, 'apt'],
    ])('%s are not said missing when the machine is cut', async (_what, of, manager) => {
        // Given - a machine lost at the first question to the manager
        const { asked, big } = cut(of);

        // When - the file is planned
        const refused = await plannedBy(big);

        // Then - the refusal says the manager could not be asked and why, and few questions followed the first
        expect(refused).toContain(`${manager} could not be asked`);
        expect(refused).toContain('the connection was lost');
        expect(refused).not.toContain('named exactly');
        expect(asked.length).toBeLessThanOrEqual(5);
    });
});
