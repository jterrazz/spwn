import { expired, read, signedIn, signedOut, unread, unreadWhy } from '../signin.ts';
import type { Mark } from '../signin.ts';

const out: Mark = { exit: 1, says: 'ENEEDAUTH' };
const gone: Mark = { exit: 1, says: 'E401' };

describe('signin', () => {
    test("testTheProvidersOwnProgramDecides: a sign-in is the state the provider's program says, and anything else is unread", () => {
        // Given - what the provider's program answered, exit and print
        const answers = [
            [0, 'ada\n'],
            [0, 'ada@example.com\n'],
            [1, 'npm error code E401\n'],
            [1, 'npm error code ENEEDAUTH\n'],
            [1, 'npm error code ECONNREFUSED\n'],
            [127, ''],
        ] as const;

        // When - each is read by the marks of its entry
        const states = answers.map(([exit, printed]) => read(exit, printed, out, gone));

        // Then - each is the state its program said, with the account kept only for a sign-in
        expect(states).toStrictEqual([
            [signedIn, 'ada'],
            [signedIn, 'a…@example.com'],
            [expired, ''],
            [signedOut, ''],
            [unread, ''],
            [unread, ''],
        ]);
    });

    test("testWhatIsNoAccountsNameIsWithheldWhole: a print that is no account's name is a sign-in with no letter of it kept", () => {
        // Given - what a provider's program printed in the place of an account, a token above all
        const printed = [
            'gho_PLANTED-SECRET-of-the-screen',
            'github_pat_11PLANTEDSECRET',
            'npm_PLANTEDSECRET00000000000000000000',
            'ada\ngho_PLANTEDSECRET',
            'Bearer PLANTEDSECRET',
            'a'.repeat(65),
            '0f3a9c5e8d7b6a4f3e2d1c0b9a8f7e6d5c4b3a29',
            '7F3A9C00-1111-4222-8333-7F3A9C7F3A9C',
            '7f3a9c00-1111-4222-8333-7f3a9c7f3a9c',
            '0f3a9c5e8d7b6a4f3e2d1c0b9a8f7e6d',
            'ada-0f3a9c5e8d7b6a4f3e2d1c0b9a8f7e6d5c4b',
        ];

        // When - each is read as a program that exited 0
        const states = printed.map((one) => read(0, one, out, gone));

        // Then - each is signed in, and its account withheld whole
        expect(states).toStrictEqual(printed.map(() => [signedIn, '']));
    });

    // invariant: E2E-FIX-B #24: a sign-in left unread says why, from the program and its exit, never what it printed.
    test('testAnUnreadSignInSaysWhy: the program missing, or the exit its entry marks as no state', () => {
        // Given - a program the machine lacks, and one that answered an exit its entry does not mark
        const command = ['gh', 'auth', 'status'];

        // When - each is said
        const said = [unreadWhy(command, 127), unreadWhy(command, 4)];

        // Then - the first names the program missing, the second the command and its exit
        expect(said).toStrictEqual([
            '`gh` is not on this machine, so nobody can be read as signed in',
            '`gh auth status` answered exit 4, which its entry reads as neither signed in nor out',
        ]);
    });
});
