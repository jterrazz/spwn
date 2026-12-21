import { planning } from '../../../../../kernel/call/call.ts';
import { keychain as service } from '../../../../../kernel/configuration/place.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { compose, keychainFile, keychainProtected } from '../../../composition.ts';
import { Field } from '../__setup__/field.ts';
import { interactionNotAllowed, Keys } from '../__setup__/keychain-door.adapter.ts';
import { ask, clock, code, thrown, typed } from '../__setup__/mac.ts';
import { Presence } from '../__setup__/presence.ts';

const here = given(background());
const account = 'vault.deploy-token';

describe('protected', () => {
    test('native stores cannot fall back to a name-only grant or delivery', async () => {
        // Given - the engine has a keychain but no trusted startup resolver
        const presence = new Presence();
        const results = [];
        const door = new Keys();
        const field = new Field(typed);
        const keychain = keychainFile(door, '/tmp/proof.keychain-db');
        const vault = compose({
            clock,
            keychain,
            field,
            presence,
            shelf: inProcess(),
            machines: async () => await Promise.resolve(['build']),
        });
        const name = 'deploy-token';
        const add = await ask(vault.calls, here, 'vault.add', { name });

        // When - a local name alone asks for permission
        const approval = await ask(vault.calls, here, 'vault.grant', { secret: name, to: 'build' });
        results.push(
            code(add.error),
            code(approval.error),
            await thrown(async () => await vault.deliver(here, 'build', name)),
        );

        // Then - there is no fallback to the old unscoped delivery
        expect(results).toStrictEqual(['', 'vault.unknown-machine', 'vault.not-granted']);
        expect(presence.asked).toStrictEqual([]);
    });

    test('an unsigned engine or missing entitlement refuses at plan and use before asking', async () => {
        // Given - builds without the protected capability
        const field = new Field(typed);
        const door = new Keys();
        const results = [];
        for (const status of [-4, -34_018, -25_243, undefined, true]) {
            const keychain = keychainProtected(
                door,
                () => status,
                () => -4,
            );
            const vault = compose({ clock, keychain, field, shelf: inProcess() });

            // When - local entry and every store operation are attempted
            for (const context of [planning(here), here]) {
                const result = await ask(vault.calls, context, 'vault.add', {
                    name: 'deploy-token',
                });
                results.push(code(result.error));
            }
            results.push(
                await thrown(async () => await keychain.open(here, account)),
                await thrown(async () => {
                    await keychain.keep(here, account, hold('test', typed));
                }),
                await thrown(async () => {
                    await keychain.drop(here, account);
                }),
                await thrown(async () => await keychain.forget(here)),
            );
        }

        // Then - attempts reach neither the value nor a fallback store
        expect(results).toStrictEqual(
            Array.from({ length: 5 }, () => [
                'vault.no-keychain',
                'vault.no-keychain',
                'keychain.untrusted',
                'keychain.untrusted',
                'keychain.untrusted',
                'keychain.untrusted',
            ]).flat(),
        );
        expect([field.reasons, door.asked]).toStrictEqual([[], []]);
    });

    test('a protected plan checks only item existence and a grant needs its consumer', async () => {
        // Given - a protected door that counts value reads separately
        const door = new Keys();
        const field = new Field(typed);
        const checked: string[] = [];
        const keychain = keychainProtected(
            door,
            () => 1,
            (item) => {
                checked.push(item);
                return door.items.has(item) ? 1 : -25_300;
            },
        );
        const vault = compose({ clock, keychain, field, shelf: inProcess() });

        // When - an add is planned
        const result = await ask(vault.calls, planning(here), 'vault.add', {
            name: 'deploy-token',
        });

        // Then - only the presence of the name was checked
        expect([code(result.error), checked, door.asked, field.reasons]).toStrictEqual([
            '',
            [account],
            [],
            [],
        ]);
    });

    test('successors share only their protected channel and locked access stays closed', async () => {
        // Given - a fresh protected store reached by a supported engine
        const door = new Keys();
        const keys = keychainProtected(
            door,
            () => 1,
            (item) => (door.items.has(item) ? 1 : -25_300),
        );
        await keys.keep(here, account, hold('test', typed));

        // When - a successor, another channel and a locked store try to open it
        const successor = keychainProtected(
            door,
            () => 1,
            (item) => (door.items.has(item) ? 1 : -25_300),
        );
        const opened = await successor.open(here, account);
        const other = keychainProtected(
            door,
            () => -25_243,
            () => -4,
        );
        const refused = await thrown(async () => await other.open(here, account));
        door.refuses = { read: interactionNotAllowed };
        const locked = await thrown(async () => await successor.open(here, account));
        door.refuses = {};
        const count = await successor.forget(here);

        // Then - the file keychain was never consulted
        expect(opened.reveal()).toStrictEqual(typed);
        expect([refused, locked, count]).toStrictEqual([
            'keychain.untrusted',
            'keychain.locked',
            1,
        ]);
        expect([...new Set(door.asked.map((act) => act.path))]).toStrictEqual([
            `protected:${service}`,
        ]);
    });
});
