import { opened, placed, served, told, unmade } from '../__setup__/homes.ts';

const kibibyte = 1024;

// value: the longest word the proof starts a program with, below the 128 KiB Linux gives one.
const longest = 100 * kibibyte;

afterAll(unmade);

describe('large', () => {
    // invariant: what a person's command carries reaches the engine whole: a system starts no program with more than
    // about a mebibyte of words, and up to there each command is answered.
    test('a command of 256 KiB and one of about a mebibyte are answered by the engine', async () => {
        // Given - an engine open in a home of its own
        const place = placed();
        opened(place.home);
        const ready = await served(place.home);

        // When - the command line asks it to run a command that long on a machine it does not hold
        const said = [3, 9].map((words) =>
            told(place.home, [
                'machines',
                'exec',
                'absent',
                '--',
                'true',
                ...Array.from({ length: words }, () => 'a'.repeat(longest)),
            ]),
        );

        // Then - each ends with the engine's own refusal, as a short one does
        const short = told(place.home, ['machines', 'exec', 'absent', '--', 'true']);
        expect([ready, short.stderr === '']).toStrictEqual([true, false]);
        expect(said.map((one) => [one.exit, one.stderr])).toStrictEqual([
            [short.exit, short.stderr],
            [short.exit, short.stderr],
        ]);
    }, 60_000);
});
