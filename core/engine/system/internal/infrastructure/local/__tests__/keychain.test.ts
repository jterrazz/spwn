import { keychainOf } from '../keychain.ts';

describe('keychain', () => {
    test("the door's statuses are answered as they are, and its values as values", () => {
        // Given - an addon that keeps, reads, deletes and forgets, and one that answers each act a status
        const value = Uint8Array.of(1, 2, 3);
        const acting = keychainOf({
            keychainDelete: () => 0,
            keychainFind: () => value,
            keychainForget: () => 2,
            keychainKeep: () => 0,
        });
        const locked = keychainOf({
            keychainDelete: () => -25_293,
            keychainFind: () => -25_300,
            keychainForget: () => -25_294,
            keychainKeep: () => -25_293,
        });

        // When - each act is asked of both
        const answered = [acting, locked].map((keys) => [
            keys.keep('/k', 'vault.a', value),
            keys.read('/k', 'vault.a'),
            keys.delete('/k', 'vault.a'),
            keys.forget('/k'),
        ]);

        // Then - the values are the addon's, and each status is said as the framework's own number
        expect(answered).toStrictEqual([
            [{ value: undefined }, { value }, { value: undefined }, { value: 2 }],
            [{ status: -25_293 }, { status: -25_300 }, { status: -25_293 }, { status: -25_294 }],
        ]);
    });

    test('what the addon answers that is no status of its act is a refusal, never a value', () => {
        // Given - an addon that answers each act a value of another act, a number above zero, a text and nothing
        const odd = [1, 'a value', undefined, 0.5] as const;
        const told = odd.map((answer) =>
            keychainOf({
                keychainDelete: () => answer,
                keychainFind: () => answer,
                keychainForget: () => (answer === 1 ? -1.5 : answer),
                keychainKeep: () => answer,
            }),
        );

        // When - each act is asked
        const answered = told.flatMap((keys) => [
            keys.keep('/k', 'vault.a', Uint8Array.of(1)),
            keys.read('/k', 'vault.a'),
            keys.delete('/k', 'vault.a'),
            keys.forget('/k'),
        ]);

        // Then - every act is refused as errSecDecode
        expect(answered).toStrictEqual(answered.map(() => ({ status: -26_275 })));
    });
});
