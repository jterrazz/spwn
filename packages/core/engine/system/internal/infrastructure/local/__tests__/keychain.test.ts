import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { keychainOf } from '../keychain.ts';
import { loadedDoor } from './__setup__/door.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const { door, state } = loadedDoor(temporaryFolder);

afterAll(() => {
    rmSync(state, { force: true, recursive: true });
});

onGuest('keychain of the loaded door', () => {
    afterEach(settled);

    test("the addon's forgetting of a path that holds no keychain is a status below zero, never a count", () => {
        // Given - a folder, a plain file, a missing file, a link to the plain file, and a path through a dot
        const made = mkdtempSync(join(tmpdir(), 'door-keychain-'));
        const root = realpathSync(made);
        writeFileSync(join(root, 'plain.keychain-db'), 'no keychain');
        symlinkSync(join(root, 'plain.keychain-db'), join(root, 'link.keychain-db'));
        const paths = [
            root,
            join(root, 'plain.keychain-db'),
            join(root, 'missing.keychain-db'),
            join(root, 'link.keychain-db'),
            `${root}/./plain.keychain-db`,
        ];

        // When - the program's items are forgotten at each, through the loaded door
        const answered = paths.map((path) => door.keychain.forget(path));
        rmSync(root, { force: true, recursive: true });

        // Then - each is refused below zero, and the link and the dotted path before the framework is asked
        expect(answered.map((one) => 'status' in one && one.status < 0)).toStrictEqual(
            paths.map(() => true),
        );
        expect(answered.slice(3)).toStrictEqual([{ status: -50 }, { status: -50 }]);
    });
});

describe('keychain', () => {
    test("the door's statuses are answered as they are, and its values as values", () => {
        // Given - an addon that keeps, reads, deletes and forgets, and one that answers each act a status
        const value = Uint8Array.of(1, 2, 3);
        const acting = keychainOf({
            keychainAdd: () => 0,
            keychainDelete: () => 0,
            keychainFind: () => value,
            keychainForget: () => 2,
            keychainHolds: () => 0,
            keychainKeep: () => 0,
        });
        const locked = keychainOf({
            keychainAdd: () => -25_299,
            keychainDelete: () => -25_293,
            keychainFind: () => -25_300,
            keychainForget: () => -25_294,
            keychainHolds: () => -25_300,
            keychainKeep: () => -25_293,
        });

        // When - each act is asked of both
        const answered = [acting, locked].map((keys) => [
            keys.add('/k', 'vault.a', value),
            keys.keep('/k', 'vault.a', value),
            keys.read('/k', 'vault.a'),
            keys.delete('/k', 'vault.a'),
            keys.forget('/k'),
            keys.holds('/k', 'vault.a'),
        ]);

        // Then - the values are the addon's, and each status is said as the framework's own number
        expect(answered).toStrictEqual([
            [
                { value: undefined },
                { value: undefined },
                { value },
                { value: undefined },
                { value: 2 },
                { value: undefined },
            ],
            [
                { status: -25_299 },
                { status: -25_293 },
                { status: -25_300 },
                { status: -25_293 },
                { status: -25_294 },
                { status: -25_300 },
            ],
        ]);
    });

    test('what the addon answers that is no status of its act is a refusal, never a value', () => {
        // Given - an addon that answers each act a value of another act, a number above zero, a text and nothing
        const odd = [1, 'a value', undefined, 0.5] as const;
        const told = odd.map((answer) =>
            keychainOf({
                keychainAdd: () => answer,
                keychainDelete: () => answer,
                keychainFind: () => answer,
                keychainForget: () => (answer === 1 ? -1.5 : answer),
                keychainHolds: () => answer,
                keychainKeep: () => answer,
            }),
        );

        // When - each act is asked
        const answered = told.flatMap((keys) => [
            keys.add('/k', 'vault.a', Uint8Array.of(1)),
            keys.keep('/k', 'vault.a', Uint8Array.of(1)),
            keys.read('/k', 'vault.a'),
            keys.delete('/k', 'vault.a'),
            keys.forget('/k'),
            keys.holds('/k', 'vault.a'),
        ]);

        // Then - every act is refused as errSecDecode
        expect(answered).toStrictEqual(answered.map(() => ({ status: -26_275 })));
    });
});
