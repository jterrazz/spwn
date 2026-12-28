import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { granted, holds, secret } from '../../../__tests__/vault/approved.ts';
import { creationIn, must, thrown, typed } from '../../../__tests__/vault/mac.ts';
import { keychainLocked, unreached } from '../../../contract/modes.ts';
import { Handing } from '../../../internal/application/handing.ts';
import { Items } from '../../../internal/application/items.ts';
import { openBook } from '../../../internal/application/store.ts';

const context = background();

describe('failed', () => {
    test('the copy the vault opens for a hand-over is overwritten, and the bytes it was made from, whatever became of it', async () => {
        // Given - build approved, a keychain that gives its bytes by a list the proof keeps, and the copies made of them
        const mac = await granted();
        const bytes = Uint8Array.from(typed);
        const copies: Value[] = [];
        const creation = await creationIn(mac, 'build');
        const road = {
            creation: async () => await Promise.resolve(creation),
            guests: mac.guests,
            machines: async () => await Promise.resolve(['build']),
        };
        mac.keychain.open = async () => {
            bytes.set(typed);
            return await Promise.resolve(Object.assign(hold('', bytes), { reveal: () => bytes }));
        };
        class Watched extends Items {
            override async open(...of: Parameters<Items['open']>): Promise<Value> {
                const value = await super.open(...of);
                copies.push(value);
                return value;
            }
        }
        const handing = new Handing(road, new Watched(openBook(mac.shelf), mac.keychain));

        // When - it is handed, then again to a machine that answers nothing
        await handing.hand(context, secret, creation);
        const first = [...bytes];
        mac.guests.failing = new Error('gone');
        const failed = await thrown(async () => {
            await handing.hand(context, secret, creation);
        });

        // Then - each copy is empty and every byte is zero, both times
        expect([holds(mac), failed]).toStrictEqual([typed, 'vault.unreached-machine']);
        expect(copies.map((one) => one.empty())).toStrictEqual([true, true]);
        expect([...first, ...bytes].filter((byte) => byte !== 0)).toStrictEqual([]);
    });

    test('a start that fails to hand several secrets says how many, and every reason', async () => {
        // Given - build approved for three secrets, one whose value is gone, and a machine that takes no other
        const mac = await granted();
        for (const name of ['other', 'third']) {
            await must(mac, 'vault.add', { name });
            await must(mac, 'vault.grant', { secret: name, to: 'build' });
        }
        const open = mac.keychain.open.bind(mac.keychain);
        mac.guests.failing = new Error('gone');

        // When - it starts, then starts once the keychain is locked for one of them
        const alike = await mac.vault.started(context, 'build');
        mac.keychain.open = async (at, item) => {
            if (item.includes('other')) {
                throw keychainLocked.of(item);
            }
            return await open(at, item);
        };
        const mixed = await mac.vault.started(context, 'build');

        // Then - each reason is there once with its count, and no secret is named
        const [silent, locked] = [unreached.when, keychainLocked.when];
        expect([alike, mixed]).toStrictEqual([
            `3 secrets did not arrive: ${silent}`,
            `3 secrets did not arrive: ${silent} (2); ${locked} (1)`,
        ]);
        expect(`${String(alike)}${String(mixed)}`).not.toMatch(/deploy-token|other|third/u);
    });
});
