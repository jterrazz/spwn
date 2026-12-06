import { closed } from '../modes.ts';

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
});
