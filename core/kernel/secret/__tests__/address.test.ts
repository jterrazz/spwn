import { shownAddress, shownAddresses, shownWords, withoutAddress } from '../address.ts';

// value: a secret of no shape the screen knows, so only what hides a whole part of an address hides it.
const planted = ['orchid', 'lantern', 'velvet'].join('-');
const place = 'get.example/install.sh';

describe('address', () => {
    test.each([
        ['a plain one, as it is', `https://${place}`, `https://${place}`],
        ['a port', 'https://get.example:8443/i', 'https://get.example:8443/i'],
        ['a query', `https://${place}?k=${planted}`, `https://${place}?withheld`],
        ['a fragment', `https://${place}#${planted}`, `https://${place}#withheld`],
        ['a user alone', `https://${planted}@${place}`, `https://withheld@${place}`],
        [
            'all three',
            `http://me:${planted}@${place}?k=${planted}#${planted}`,
            `http://withheld@${place}?withheld#withheld`,
        ],
        [
            'a password with a slash',
            `https://me:a/${planted}@${place}`,
            `https://withheld@${place}`,
        ],
        ['no scheme', `me:${planted}@${place}?${planted}`, `withheld@${place}?withheld`],
        ['a space in its query', `https://${place}?a b ${planted}`, `https://${place}?withheld`],
        ['an empty query', `https://${place}?`, `https://${place}`],
    ])('an address is shown by its scheme, host and path: %s', (_what, address, shown) => {
        // Given - the address

        // Then - every other part says it is withheld, and showing it again changes nothing
        expect(shownAddress(address)).toBe(shown);
        expect(shownAddress(shown)).toBe(shown);
    });

    test('each address of a sentence is shown so, and the rest of the sentence stays', () => {
        // Given - a sentence of apt with two addresses
        const said = `E: 'https://me:${planted}@a.example/u?k=${planted}' and http://b.example/u, noble`;

        // Then - the marks around them stay
        expect(shownAddresses(said)).toBe(
            "E: 'https://withheld@a.example/u?withheld' and http://b.example/u, noble",
        );
    });

    test('a word of a command is shown as an address only when it is one', () => {
        // Given - a command with a script and an address
        const words = [
            '/bin/sh',
            '-c',
            'fetch "https://x.example/?a=b" now',
            `https://${place}?k=1`,
        ];

        // Then - the script is left as it runs
        expect(shownWords(words)).toStrictEqual([
            '/bin/sh',
            '-c',
            'fetch "https://x.example/?a=b" now',
            `https://${place}?withheld`,
        ]);
    });

    test('what a tool says of an address holds no hidden part of it, whole, alone or decoded', () => {
        // Given - an address whose value is encoded, and a tool that repeats it in three ways
        const address = `https://${place}?k=${planted}%21&v=2`;
        const said = `got ${address}\nk is ${planted}%21\nread ${planted}! at v 2\n`;

        // Then - only what is shown is left, and a short value is a word like any other
        expect(withoutAddress(said, address)).toBe(
            `got https://${place}?withheld\nk is withheld\nread withheld at v 2\n`,
        );
    });
});
