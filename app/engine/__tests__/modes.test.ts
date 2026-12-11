import { channels } from '@spwn/core/kernel/configuration/channels';

import { closed, held } from '../modes.ts';

describe('modes', () => {
    // invariant: a refusal that sends the owner to an app names it by its channel's name, in its subject, and its own
    // words name no app, so the release and next each send him to themselves (SPACES-3 read, finding 1).
    test("the engine's closed names no app in its words, and its subject names the channel's", () => {
        // Given - the failure of a call asked with the app closed, as the engine makes it
        const said = closed.of('Spwn Next');

        // Then - its sentence and its repair name no app, and its subject is the one handed
        expect(
            [closed.when, closed.repair].filter((words) => words.includes('Spwn')),
        ).toStrictEqual([]);
        expect(said.subject).toBe('Spwn Next');
    });

    // invariant: an engine refused the lock names no app, since its words are one literal and each channel's app holds
    // its own socket: the holder is the socket its sentence names, by its path (plan amendment 190).
    test("the engine's held names no app in its words, and sends the owner to the app that holds the socket named", () => {
        // Given - the failure of an engine refused the lock, as the engine makes it
        const said = held.of('/h/.local/state/spwn-next/engine.sock: pid 7');

        // Then - its sentence and its repair name no app of any channel, and its subject is the socket's path
        expect(
            [held.when, held.repair].filter((words) =>
                Object.values(channels).some(({ app }) => words.includes(app)),
            ),
        ).toStrictEqual([]);
        expect([held.repair, said.subject]).toStrictEqual([
            'quit the app that holds it, or wait for it to end, then open it again',
            '/h/.local/state/spwn-next/engine.sock: pid 7',
        ]);
    });
});
