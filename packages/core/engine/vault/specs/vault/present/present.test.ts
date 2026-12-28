import { planning } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Field } from '../../../__tests__/vault/field.ts';
import { Guests } from '../../../__tests__/vault/guests.adapter.ts';
import { Keys, noAccessForItem } from '../../../__tests__/vault/keychain-door.adapter.ts';
import { ask, clock, code, typed } from '../../../__tests__/vault/mac.ts';
import { Presence } from '../../../__tests__/vault/presence.ts';
import { compose, keychainFile } from '../../../composition.ts';

const here = given(background());
const plan = planning(here);
const secret = 'deploy-token';

function vaultOver(door: Keys, guests = new Guests()) {
    return compose({
        guests,
        clock,
        creation: async () => await Promise.resolve('build@20261130T000000Z'),
        field: new Field(typed),
        keychain: keychainFile(door, '/keychains/login.keychain-db'),
        machines: async () => await Promise.resolve(['build']),
        presence: new Presence(),
        shelf: inProcess(),
    });
}

describe('present', () => {
    test('no plan, addition, revocation or removal, nor the grant to a stopped machine, reads a value to learn that a secret is there', async () => {
        // Given - a vault over the door of the keychain, which says each act it was asked
        const door = new Keys();
        const guests = new Guests();
        guests.off.add('build');
        const { calls } = vaultOver(door, guests);

        // When - a secret is planned and added, planned and granted, revoked, planned and removed
        const codes: string[] = [];
        for (const [context, name, input] of [
            [plan, 'vault.add', { name: secret }],
            [here, 'vault.add', { name: secret }],
            [plan, 'vault.grant', { secret, to: 'build' }],
            [here, 'vault.grant', { secret, to: 'build' }],
            [here, 'vault.revoke', { from: 'build', secret }],
            [plan, 'vault.remove', { secret }],
            [here, 'vault.remove', { secret }],
        ] as const) {
            const { error } = await ask(calls, context, name, input);
            codes.push(code(error));
        }

        // Then - each answered, the door was asked whether the item is there, and never for its value
        const acts = new Set(door.asked.map((one) => one.act));
        expect(codes).toStrictEqual(codes.map(() => ''));
        expect([acts.has('holds'), acts.has('read')]).toStrictEqual([true, false]);
    });

    test('an item another build kept is there for the vault, though its value cannot be read', async () => {
        // Given - an item the book does not name, which refuses its value to this build
        const door = new Keys();
        door.items.set(`vault.${secret}`, typed);
        door.refuses = { read: noAccessForItem };
        const { calls } = vaultOver(door);

        // When - the name is planned again, then cleared
        const taken = await ask(calls, plan, 'vault.add', { name: secret });
        const cleared = await ask(calls, here, 'vault.remove', { secret });

        // Then - the name is taken, and can be cleared
        expect([code(taken.error), code(cleared.error), door.items.size]).toStrictEqual([
            'vault.duplicate',
            '',
            0,
        ]);
    });
});
