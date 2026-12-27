import { parseAddress } from '../../../machines/plugins/git-identity/address.ts';

// value: what Go's `net/mail` answered for each line on go 1.27.3, 2026-12-03: its display name and its address, or
// undefined where it refused.
const answered: readonly (readonly [string, readonly [string, string] | undefined])[] = [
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
    test('an identity is read as a name and an address in brackets', () => {
        // Given - lines with their answers, the route of an old address, which is refused, among them

        // When - each is read
        const read = answered.map(([line]) => parseAddress(line));

        // Then - each is answered so
        expect(read).toStrictEqual(answered.map(([, answer]) => answer));
    });
});
