import { expired, read, signedIn, signedOut, unread, unreadWhy } from '../signin.ts';
import type { Mark, Proof } from '../signin.ts';

const out: Mark = { exit: 1, says: 'ENEEDAUTH' };
const gone: Mark = { exit: 1, says: 'E401' };
const inside: Proof = { account: true, exit: 0, says: '' };
const marks = { gone, inside, out };

// invariant: a sign-in left unread says why, from the program and its exit, never what it printed.
function unreadExit(): void {
    // Given - an account status command can be missing or return no usable identity
    const command = ['gh', 'auth', 'status'];

    const said = [unreadWhy(command, 127), unreadWhy(command, 4), unreadWhy(command, 0)];

    // Then - the explanation distinguishes a missing program, an unknown exit and an empty reply
    expect(said).toStrictEqual([
        '`gh` is not on this machine, so nobody can be read as signed in',
        '`gh auth status` answered exit 4, which its entry reads as neither signed in nor out',
        '`gh auth status` answered exit 0 without the words that say who is signed in',
    ]);
}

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
        const states = answers.map(([exit, printed]) => read(exit, { output: printed }, marks));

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
        const states = printed.map((one) => read(0, { output: one }, marks));

        // Then - each is signed in, and its account withheld whole
        expect(states).toStrictEqual(printed.map(() => [signedIn, '']));
    });

    test('an exit 0 without the account, or without the words its entry names, is unread', () => {
        // Given - an entry marked by the account, one marked by words, and one whose mark names neither
        const worded = { ...marks, inside: { account: false, exit: 0, says: 'signed in' } };
        const bare = { ...marks, inside: { account: false, exit: 0, says: '' } };

        // When - each program exits 0, with no words, then with some
        const states = [marks, worded, bare].map((one) =>
            ['', '\n', 'signed in\n'].map((output) => read(0, { output }, one)[0]),
        );

        // Then - a proof is what the entry names alone, and a mark of nothing proves nothing
        expect(states).toStrictEqual([
            [unread, unread, signedIn],
            [unread, unread, signedIn],
            [unread, unread, unread],
        ]);
    });

    test(
        'testAnUnreadSignInSaysWhy: the program missing, or the exit its entry marks as no state',
        unreadExit,
    );
});
