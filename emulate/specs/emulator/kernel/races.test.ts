import { settled } from '@spwn/emulate';

import { ending, grounded, systems } from './__setup__/grounded.ts';

// invariant: a form whose answer is a race of the real kernel is refused until EMULATE-SIMULATE answers it by its
// scheduler (plan amendment 56): a shell that starts a sleep beside the one it runs and says nothing, whose group a
// signal may reach before or after its fork, so the real kernel ends it whole or leaves a sleep holding its output.
describe('races', () => {
    afterEach(settled);

    test.each(systems)(
        'a script that never says it forked its sleeps is refused on $name',
        async (system) => {
            // Given - a machine, its door loaded
            const { kernel } = await grounded(system);

            // When - the unsynced pair of sleeps is started and its end awaited
            const started = await kernel.spawn({
                args: ['-c', 'sleep 30 & sleep 30'],
                environment: { PATH: '/usr/bin:/bin' },
                program: '/bin/sh',
                session: true,
                streams: 'piped',
            });
            const exit = await ending(async () =>
                'value' in started ? await started.value.exited : started,
            );

            // Then - its end is the refusal, with the sentence that asks for its case
            expect(exit).toMatch(
                /^refused: nobody has proven what sh -c sleep 30 & sleep 30 answers on the emulated kernel/u,
            );
        },
    );
});
