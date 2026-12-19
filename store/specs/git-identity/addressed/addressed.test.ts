import { parseAddress } from '../../../plugins/git-identity/address.ts';

// value: what Go's `net/mail` answered for each line on go 1.27.3, 2026-12-03: its display name and its address, or
// undefined where it refused.
const asGoReads: readonly (readonly [string, readonly [string, string] | undefined])[] = [
    ['Ada Lovelace <ada@example.com>', ['Ada Lovelace', 'ada@example.com']],
    ['"Lovelace, Ada" <ada@example.com>', ['Lovelace, Ada', 'ada@example.com']],
    ['=?utf-8?q?Ada_L=C3=B6velace?= <ada@example.com>', ['Ada Lövelace', 'ada@example.com']],
    ['=?UTF-8?B?QWRh?= =?utf-8?q?_x?= <ada@example.com>', ['Ada x', 'ada@example.com']],
    ['Ada (the countess) Lovelace <ada@example.com>', ['Ada Lovelace', 'ada@example.com']],
    ['Ada <@relay.example:ada@example.com>', undefined],
    ['Ada <"a b"@example.com>', ['Ada', 'a b@example.com']],
    ['Ada <ada@[192.0.2.1]>', ['Ada', 'ada@[192.0.2.1]']],
    ['Ada <ada@>', undefined],
    ['Ada <.ada@example.com>', undefined],
    ['Ada <ada..x@example.com>', undefined],
    ['Ada <ada@example.com', undefined],
    ['"Ada <ada@example.com>', undefined],
    ['Ada =?bogus?q?x?= <ada@example.com>', ['Ada', 'ada@example.com']],
    ['Ada (open <ada@example.com>', undefined],
    ['Ada.L. Lovelace <ada@example.com>', ['Ada.L. Lovelace', 'ada@example.com']],
    [String.raw`Ada\ L <ada@example.com>`, undefined],
    [String.raw`"A\"da" <ada@example.com>`, ['A"da', 'ada@example.com']],
    ['=?iso-8859-1?q?Ren=E9?= <ada@example.com>', ['René', 'ada@example.com']],
    ['=?US-ASCII?q?Ad=E9?= <ada@example.com>', ['Ad�', 'ada@example.com']],
    ['=?utf-8?b?QWRh?= <ada@example.com>', ['Ada', 'ada@example.com']],
    ['=?utf-8?b?QW?= <ada@example.com>', ['=?utf-8?b?QW?=', 'ada@example.com']],
    ['', undefined],
];

describe('addressed', () => {
    test('an identity is read as the oracle reads a name and an address in brackets', () => {
        // Given - the lines the oracle was asked, with its answers, the route of an old address, which it refuses, among them

        // When - each is read
        const read = asGoReads.map(([line]) => parseAddress(line));

        // Then - each is read as the oracle read it, the lines it refused refused
        expect(read).toStrictEqual(asGoReads.map(([, answer]) => answer));
    });
});
