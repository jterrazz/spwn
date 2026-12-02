import { settled } from '@spwn/specs/systems';

import { arranged } from './__setup__/arranged.ts';
import { story, storyNames } from './__setup__/story.ts';

const { sshd } = arranged();
const checks = await story(sshd);

// invariant: `specs/adapters/sshd/main.go`'s story, told on ssh2 to a real sshd of the guest: a print not its own is
// refused before any signature, the pinned one lets the device key in, a command's words, exit and bounded output come
// through unchanged, a command cut ends with what it printed, a MiB and more crosses stdin, and the owner's own
// `/usr/bin/ssh` is let in through the link's agent to the pinned host alone.
describe('story.guest', () => {
    afterEach(settled);

    test('it tells the story it was written to tell', () => {
        // Given - the story told to the guest's real sshd

        // Then - each step of it is there, in order
        expect(checks.map((each) => each.name)).toStrictEqual([...storyNames]);
    });

    test.each(storyNames.map((name) => [name] as const))('%s', (name) => {
        // Given - the story told to the guest's real sshd

        // Then - this step holds
        expect(checks.find((each) => each.name === name)).toMatchObject({ ok: true });
    });
});
