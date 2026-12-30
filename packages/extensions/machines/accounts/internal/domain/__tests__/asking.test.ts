import { Asking, elsewhere } from '../asking.ts';
import type { Asks } from '../asking.ts';

const page = 'https://github.com/login/device';
const github: Asks = { code: { after: 'one-time code', shape: 'XXXX-XXXX' }, pages: [page] };
const npm: Asks = {
    besides: ['https://registry.npmjs.org/'],
    pages: ['https://www.npmjs.com/login', 'https://www.npmjs.com/auth/cli'],
};
const first = '! First copy your one-time code: 1A2B-3C4D\n';
const opens = `Open this URL to continue in your web browser: ${page}\n`;

// value: what a sign-in shows for the pieces its program says, the pieces that show nothing left out.
function shown(asks: Asks, ...pieces: readonly string[]): readonly unknown[] {
    const asking = new Asking(asks);
    return pieces.map((one) => asking.told(one)).filter((one) => one !== undefined);
}

// value: what npm's entry shows of words cut in two at every place, then one letter at a time.
const cut = (said: string): readonly unknown[] => [
    ...Array.from(said, (_, at) => shown(npm, said.slice(0, at), said.slice(at))),
    shown(npm, ...Array.from(said)),
];

describe('asking', () => {
    test('a code is shown once, with the page of its entry, before the program names the page', () => {
        // Given - what gh prints with no terminal, and what an older one prints
        const older = '- Press Enter to open github.com in your browser... ';

        // Then - each shows the code with the entry's own page
        expect(shown(github, first, opens, first)).toStrictEqual([
            { address: page, code: '1A2B-3C4D' },
        ]);
        expect(shown(github, first, older)).toStrictEqual([{ address: page, code: '1A2B-3C4D' }]);
    });

    test('a code cut in pieces is shown whole or not at all', () => {
        // Given - every place its line can be cut in two, and one letter at a time
        const cuts = Array.from(first, (_, at) =>
            shown(github, first.slice(0, at), first.slice(at)),
        );

        // Then - each shows the one code
        const whole = [{ address: page, code: '1A2B-3C4D' }];
        expect(cuts).toStrictEqual(cuts.map(() => whole));
        expect(shown(github, ...Array.from(first))).toStrictEqual(whole);
        expect(shown(github, first.trimEnd())).toStrictEqual([]);
    });

    test('an address cut in pieces is judged whole', () => {
        // Given - a page of the entry and one elsewhere, cut in two at every place and one letter at a time
        const address = 'https://www.npmjs.com/login?next=/login/cli/7f3a9c00';
        const [ours, theirs] = [
            cut(`${address}\n`),
            cut('https://www.npmjs.com.evil.example/login\n'),
        ];

        // Then - the first is shown once and whole, and the second is refused
        expect(ours).toStrictEqual(ours.map(() => [{ address }]));
        expect(theirs).toStrictEqual(theirs.map(() => [elsewhere]));
    });

    test.each([
        ['copied', '! One-time code (1A2B-3C4D) copied to clipboard\n'],
        ['copied, in bold', '! One-time code (\u001B[1m1A2B-3C4D\u001B[0m) copied to clipboard\n'],
        [
            'not copied',
            `X Failed to copy one-time code to clipboard\n  No clipboard utilities available.\n${first}`,
        ],
    ])('a code %s to the clipboard is the code', (_, said) => {
        // Given - what gh prints on a machine that has a clipboard, and on one that has none
        const pieces = Array.from(said);

        // Then - each shows the one code, whole or one letter at a time
        const whole = [{ address: page, code: '1A2B-3C4D' }];
        expect(shown(github, said, opens)).toStrictEqual(whole);
        expect(shown(github, ...pieces, opens)).toStrictEqual(whole);
    });

    test('a page named with no code read yet says that the code is missing', () => {
        // Given - words of another version around its code, and the page
        const asking = new Asking(github);
        const before = asking.lacksCode;
        asking.told(`! Your code is 1A2B-3C4D\n${opens}`);
        const lacks = asking.lacksCode;
        asking.told(first);

        // Then - it is missing from the page on, until the code is read
        expect([before, lacks, asking.lacksCode]).toStrictEqual([false, true, false]);
    });

    test('coloured words are read as their letters', () => {
        // Given - the code in bold, its colour cut in two
        const said = ['! First copy your one-time code: \u001B[1', 'm1A2B-3C4D\u001B[0m\n'];

        // Then - the code alone is shown
        expect(shown(github, ...said)).toStrictEqual([{ address: page, code: '1A2B-3C4D' }]);
    });

    test('nothing else the program says is shown, a secret least of all', () => {
        // Given - words with no code, a word of another shape after the words of the code, and a token
        const said = [
            'WARN-2024\n',
            'your one-time code: gho_PLANTEDSECRET\n',
            'your one-time code: 1a2b-3c4d\n',
            'your one-time code: 1A2B-3C4D-5E6F\n',
            'your one-time code 11A2B-3C4D\n',
            'token gho_PLANTEDSECRET\n',
        ];

        // Then - nothing is shown
        expect(shown(github, ...said)).toStrictEqual([]);
    });

    test('a service with no code shows the page it was given, and lets pass the ones its entry names beside', () => {
        // Given - what npm prints
        const address = 'https://www.npmjs.com/login?next=/login/cli/7f3a9c00';
        const said = [
            'npm notice Log in on https://registry.npmjs.org/\n',
            'Login at:\n',
            address,
            '\n',
        ];

        // Then - the page alone is shown, once it is whole
        expect(shown(npm, ...said)).toStrictEqual([{ address }]);
    });

    test.each([
        'https://github.com.evil.example/login/device',
        'https://evil.example/login/device',
        'https://evil.example/https://github.com/login/device',
        'https://github.com@evil.example/login/device',
        'https://ada@github.com/login/device',
        'https://github.com:8443/login/device',
        'http://github.com/login/device',
        'https://github.com/login/devices',
        'https://github.com/login/device/../../evil',
        'ssh://github.com/login/device',
    ])('%s is a page elsewhere', (address) => {
        // Given - a program that names it before or after its code
        const said = `Open ${address}\n`;

        // Then - it is refused, and never what is shown
        expect(shown(github, said)).toStrictEqual([elsewhere]);
        expect(shown(github, first, said).at(-1)).toBe(elsewhere);
    });

    test('a program that prints without end is held to its last words', () => {
        // Given - a thousand pieces of a thousand letters, then the code
        const said = Array.from({ length: 1000 }, () => 'x'.repeat(1000));

        // Then - the code is still found
        expect(shown(github, ...said, '\n', first)).toStrictEqual([
            { address: page, code: '1A2B-3C4D' },
        ]);
    });

    test('a line cannot complete a prompt that has left the last 4096 characters', () => {
        // Given - a prompt followed by a screenful of blanks, then an unrelated line
        const past = ['One-time code:', ' '.repeat(4096), '9Z8Y-7X6W\n'];

        // Then - only the fresh prompt and its code are shown
        expect(shown(github, ...past, first)).toStrictEqual([{ address: page, code: '1A2B-3C4D' }]);
    });
});
