import { sessionLed } from '../../../__tests__/environment/root/acts.ts';

describe('started', () => {
    test('the child of a plan leads a session of its own, so sudo ties its ticket to that child and to no terminal', async () => {
        // Given - the child of a plan, started as every plan starts it

        // When - it says the process it is and the group it stands in
        const [pid, group] = await sessionLed();

        // Then - it leads its own group, which a program started outside a session of its own never does
        expect([pid, pid !== '']).toStrictEqual([group, true]);
    });
});
