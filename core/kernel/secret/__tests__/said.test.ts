import { exitSaid, lastSaid } from '../said.ts';

// value: a token of no issuer's shape, made here so none is written whole, cut in the two parts a terminal breaks it in.
const token = ['aB3d', 'eF6h', 'jK9m'].join('').repeat(5);
const parts = [token.slice(0, 40), token.slice(40)] as const;
const issued = ['ghp', 'a1B2'.repeat(9)].join('_');
const bound = 65_536;

// value: whether any part of a token this long is told.
function leaks(said: string, whole = token, seen = 6): boolean {
    return Array.from({ length: whole.length - seen + 1 }, (_, at) =>
        whole.slice(at, at + seen),
    ).some((part) => said.includes(part));
}

describe('said', () => {
    test.each([
        ['its end alone too short to be one', `key ${parts.join('\n')}\nfailed: no`],
        [
            'each part too short to be one',
            `key ${token.slice(0, 20)}\n${token.slice(20, 40)}\nfailed: no`,
        ],
        [
            'three lines',
            `key ${token.slice(0, 15)}\n${token.slice(15, 30)}\n  ${token.slice(30, 45)}\nfailed: no`,
        ],
        ['words after its end', `key ${parts.join('\n')} was refused\nfailed: no`],
        ['a backslash at the end of the line', `key ${parts.join('\\\n')}\nfailed: no`],
        ['the mark of a quote', `> key ${parts.join('\n> ')}\n> failed: no`],
        ['the mark of a frame', `  | key ${parts.join('\n  | ')}\n  | failed: no`],
        ['the ends of lines of Windows', `key ${parts.join('\r\n')}\r\nfailed: no`],
    ])('a token broken over lines is withheld on each: %s', (_case, errors) => {
        // Given - an answer that breaks a token

        // When - its end is told
        const said = lastSaid(errors);

        // Then - no part of the token is, and the rest or the word for it is
        expect([leaks(said), said.includes('withheld')]).toStrictEqual([false, true]);
    });

    test('a token of a known issuer broken before it is one is withheld whole, and the sentence after it told', () => {
        // Given - an issuer's token broken after its first letters
        const errors = `using ${issued.slice(0, 10)}\n${issued.slice(10)}\nerror: refused by the server`;

        // When - its end is told
        const said = lastSaid(errors);

        // Then - the sentence alone is left beside the marks
        expect(said).toBe('using withheld; withheld; error: refused by the server');
    });

    test.each([
        ['a word after a backslash', `key ${parts[0]}\\\nabcdefgh was refused`, ' was refused'],
        ['the name of a package', `key ${parts[0]}\nm64`, ''],
    ])('the end of a token is withheld when it reads as %s', (_case, errors, after) => {
        // Given - a token whose end alone looks ordinary

        // When - its end is told
        const said = lastSaid(errors);

        // Then - the end is withheld with the rest of it
        expect(said.replace('\\', '')).toBe(`key withheld; withheld${after}`);
    });

    test.each([
        [
            'a sentence after a token',
            `sent ${parts[0]}\ntool: move it aside`,
            'sent withheld; tool: move it aside',
        ],
        [
            'ordinary lines',
            'E: Could not get lock /var/lib/dpkg/lock-frontend\nE: Unable to lock',
            'E: Could not get lock /var/lib/dpkg/lock-frontend; E: Unable to lock',
        ],
        ...[
            ['packages', 'python3.12\nlibssl3t64\nlibcurl4t64\nlibicu74\nzlib1g'],
            [
                'packages with versions',
                'jq-1.7.1\nripgrep-14.1.0\nlibssl3t64_3.0.13-0ubuntu3.4_amd64',
            ],
            ['packages in a quote', '> python3.12\n> libssl3t64\n> libcurl4t64\n> libicu74'],
            [
                'packages of a command on many lines',
                'apt install \\\nlibssl3t64 \\\nlibcurl4t64 \\\nzlib1g',
            ],
            [
                'paths of Homebrew',
                'These files are left in\n/opt/homebrew/Cellar/python@3.12/3.12.7_1/bin\n/opt/homebrew/Cellar/jq/1.7.1\n/opt/homebrew/opt/openssl@3',
            ],
            ['checksums', `expected\n${'0a1b2c3d'.repeat(8)}\ngot\n${'4e5f6a7b'.repeat(8)}`],
        ].map(([name = '', errors = '']) => [name, errors, errors.replaceAll('\n', '; ')]),
    ])('what no token goes on in is told: %s', (_case, errors, told) => {
        // Given - an answer whose lines are apart

        // When - its end is told
        const said = lastSaid(errors);

        // Then - each line stands as it was
        expect(said).toBe(told);
    });

    test.each([1, 20, 39, 40, 41, 60])(
        'a token the bound cuts %i letters before its end is withheld, on its line and on the next',
        (kept) => {
            // Given - an answer past the bound, cut inside a token broken over two lines
            const after = `${token.slice(40)}\n${'word '.repeat(10)}\n`;
            const tail = 'pad '.repeat(20_000).slice(0, bound - kept - after.length + 20);
            const errors = `${'x '.repeat(500)}${parts[0]}\n${after}${tail}`;

            // When - its end is told, whole and with nothing but the token's line in it
            const said = [
                lastSaid(errors),
                lastSaid(
                    `${'x '.repeat(500)}${parts[0]}\n${token.slice(40)}\n${' '.repeat(bound - kept)}`,
                ),
            ];

            // Then - no part of the token is told
            expect(said.map((one) => leaks(one))).toStrictEqual([false, false]);
        },
    );

    test('one line longer than the bound tells its end, from a whole word', () => {
        // Given - one line past the bound, cut inside a token
        const errors = `${token}${'z'.repeat(3)} ${'pad '.repeat(16_382)}the disk is full`;

        // When - it is told with its exit
        const said = exitSaid({ errors, exit: 7, output: '' });

        // Then - its last words are there
        expect([
            said.startsWith('(exit 7): …'),
            said.endsWith('the disk is full'),
            leaks(said),
        ]).toStrictEqual([true, true, false]);
    });

    test('the lines a traced value runs over stay untold when the value is a broken token', () => {
        // Given - the trace of an assignment whose value is a token, then more of the value
        const errors = `+ T=${parts.join('\n')}\nmore of it\n+ curl x\nfailed: no`;

        // When - its end is told
        const said = lastSaid(errors);

        // Then - what follows the trace alone is left
        expect(said).not.toContain('more of it');
    });
});
