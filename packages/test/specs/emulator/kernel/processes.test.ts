import { integration } from '../kernel.specification.ts';
import { ending, grounded, systems } from './__setup__/grounded.ts';

// value: the process verbs the emulated kernel still refuses, no kernel case proving what they answer: the peer of a
// connection and the stream a process is held by. A lot lifts a verb by taking it out of this list in the commit that
// proves it with its kernel cases.
const stillRefused = ['held', 'peercred', 'peerpid'] as const;

// invariant: a process verb the emulated kernel does not hold is refused with the sentence that asks for its case, one
// test per verb, so a verb that starts answering fails here until its lot lifts it.
describe('processes', () => {
    test.each(stillRefused)('%s is refused until a kernel case proves it', async (verb) => {
        // Given - a machine of Linux, its door loaded
        const result = await integration.call(async (machines) => {
            const { door, kernel } = await grounded(systems[0], machines);
            const calls: Readonly<Record<(typeof stillRefused)[number], () => unknown>> = {
                held: () => kernel.self.held(),
                peercred: async () => await door.peercred({}),
                peerpid: async () => await door.peerpid({}),
            };

            // When - the verb is called
            return await ending(calls[verb]);
        });

        // Then - it is refused with the sentence that asks for its case
        expect(result.value).toMatch(
            /^refused: nobody has proven what .* answers on the emulated kernel yet: add a case$/u,
        );
    });
});
