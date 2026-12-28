import { background } from '../../../../../kernel/confirmation/context.ts';
import { isStopped } from '../reads.ts';

describe('reads', () => {
    test('a machine is stopped only when the fleet says so: one whose state could not be read is not', async () => {
        // Given - a fleet that says it is stopped, one that could not read it, and one that cannot say
        const says = { stopped: async () => await Promise.resolve(true) };
        const unread = {
            stopped: async () => await Promise.reject<boolean>(new Error('the list was refused')),
        };

        // When - each is asked of the machine
        const said = [
            await isStopped(says, background(), 'dev'),
            await isStopped(unread, background(), 'dev'),
            await isStopped({}, background(), 'dev'),
        ];

        // Then - only the first is stopped
        expect(said).toStrictEqual([true, false, false]);
    });
});
