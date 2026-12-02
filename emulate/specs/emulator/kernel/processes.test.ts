import { settled } from '@spwn/emulate';

import { ending, grounded, systems } from './__setup__/grounded.ts';

// value: the verbs the emulated kernel refuses until EMULATE-PROCESS holds processes. That lot lifts a verb by taking
// it out of this list in the commit that proves it with its kernel cases.
const stillRefused = [
    'dial',
    'getpgid',
    'getsid',
    'held',
    'kill',
    'listen',
    'peercred',
    'spawn',
] as const;

// invariant: a process verb the emulated kernel does not hold is refused with the sentence that names the lot that
// holds it, one test per verb, so a verb that starts answering fails here until its lot lifts it.
describe('processes', () => {
    afterEach(settled);

    test.each(stillRefused)('%s is refused until EMULATE-PROCESS', async (verb) => {
        // Given - a machine of Linux, its door loaded
        const { door, held, kernel } = await grounded(systems[0]);
        const calls: Readonly<Record<(typeof stillRefused)[number], () => unknown>> = {
            dial: async () => await kernel.dial(`${systems[0].root}/socket`),
            getpgid: async () => await door.getpgid(1),
            getsid: async () => await door.getsid(1),
            held: () => kernel.self.held(),
            kill: async () => await kernel.kill(1, 0),
            listen: async () => await kernel.listen(held, 'socket', 0o600),
            peercred: async () => await door.peercred({}),
            spawn: async () => await kernel.spawn({}),
        };

        // When - the verb is called
        const told = await ending(calls[verb]);

        // Then - it is refused with the sentence that names the lot that holds it
        expect(told).toMatch(/^refused: nobody has proven what .* EMULATE-PROCESS$/u);
    });
});
