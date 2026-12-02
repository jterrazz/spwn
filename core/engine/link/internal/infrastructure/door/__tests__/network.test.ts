import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import { open } from '../network.ts';
import { book, Held, refusal } from './__setup__/held.ts';

// invariant: the door listens on the one address it is given, never on every address of this Mac, and stops
// listening when its context ends.
describe('network', () => {
    test.each(['0.0.0.0:0', '[::]:0', ':0'])(
        'a door asked to listen on %s listens on nothing',
        async (address) => {
            // Given - a door of this Mac
            const mini = new Held();

            // When - it is opened on an address that names every one, or none
            const said = await refusal(
                open({ key: mini.key, recognize: book() }, background(), address),
            );

            // Then - it is refused before anything listens
            expect(said).toContain('never on every one');
        },
    );

    test('a door whose context ends stops listening', async () => {
        // Given - a door of this Mac, and a context already ended
        const mini = new Held();
        const [context, end] = withCancel(background());
        end();

        // When - it is opened on one address of the loopback
        const said = await refusal(
            open({ key: mini.key, recognize: book() }, context, '127.0.0.1:0'),
        );

        // Then - it closed its listener and returned
        expect(said).toBe('kept');
    });
});
