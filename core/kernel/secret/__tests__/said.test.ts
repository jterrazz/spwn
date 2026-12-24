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
