import { bind } from '../../../../../kernel/call/call.ts';
import { of } from '../../../../../kernel/channel/channel.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { list as devices } from '../../../../device/contract/device.ts';
import { Keychain } from '../../../__tests__/vault/keychain.adapter.ts';
import { clock } from '../../../__tests__/vault/mac.ts';
import { compose } from '../../../composition.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the test every case of the keychain's contract is a part of, as the Go names it.
const title = 'testTheFakeKeychainKeepsAsTheContractSays';

// value: the services of the items laid beside the program's own, which no act of the vault may reach.
const others = ['com.other', 'sh.spwn', 'sh.spwn.next.other'] as const;

// value: a long run of bytes of every value, the same at every run.
function noise(length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    let state = 13;
    for (let at = 0; at < length; at += 1) {
        state = (state * 48_271) % 2_147_483_647;
        bytes[at] = state % 256;
    }
    return bytes;
}

// value: values of every byte the vault may be handed: words, spaces, a newline, quotes, a NUL, letters of any script,
// and a long run of bytes of every value.
const values: readonly Uint8Array[] = [
    encoder.encode('a'),
    encoder.encode('with a space'),
    encoder.encode('one\nline\nmore\n'),
    encoder.encode('a "quote" and a \'quote\' and a \\'),
    Uint8Array.of(0, 1, 2, 0),
    encoder.encode('clé ключ 鍵'),
    noise(1500),
];

// value: a keychain of the fake, holding an item of each other service beside the program's own.
function laid(): Keychain {
    const keychain = new Keychain();
    for (const service of others) {
        keychain.others.set(
            service,
            new Map([['vault.deploy-token', encoder.encode(`kept by ${service}`)]]),
        );
    }
    return keychain;
}

// value: what each other service holds of the item laid for it, for a proof to read it untouched.
function untouched(keychain: Keychain): readonly string[] {
    return others.map((service) =>
        decoder.decode(keychain.others.get(service)?.get('vault.deploy-token')),
    );
}

const whole = others.map((service) => `kept by ${service}`);

async function opened(keychain: Keychain, item: string): Promise<string | undefined> {
    try {
        const value = await keychain.open(context, item);
        return decoder.decode(value.reveal());
    } catch {
        return undefined;
    }
}

async function kept(keychain: Keychain, items: readonly string[], plain = 'v'): Promise<void> {
    for (const item of items) {
        await keychain.keep(context, item, hold(item, encoder.encode(plain)));
    }
}

describe('contract', () => {
    test('the vault and the device compose in one program, each document of the wire named once', () => {
        // Given - the calls of the vault and the calls of the device
        const vault = compose({ clock, shelf: inProcess() });
        const device = bind(
            devices,
            async () =>
                await Promise.resolve({
                    broken: [],
                    changed: false,
                    devices: [],
                    fingerprint: '',
                    unchecked: false,
                }),
        );
        const calls = [...vault.calls, device].map((handler) => handler.meta());

        // When - the program's channels are taken
        const channels = of(calls, []).map((description) => description.channel);

        // Then - both families are there and nothing threw
        expect(channels).toStrictEqual(['devices', 'vault']);
    });

    test(`${title}: a value of any byte is kept and opened whole`, async () => {
        // Given - a keychain beside the items of other services
        const keychain = laid();

        // When - each value is kept under an item of its own, then opened
        const read: Uint8Array[] = [];
        for (const [at, plain] of values.entries()) {
            const item = `vault.value-${String.fromCodePoint(97 + at)}`;
            await keychain.keep(context, item, hold(item, plain));
            const value = await keychain.open(context, item);
            read.push(value.reveal() ?? new Uint8Array());
        }

        // Then - each is read whole, and no item of another service was reached
        expect(read).toStrictEqual([...values]);
        expect(untouched(keychain)).toStrictEqual(whole);
    });

    test(`${title}: a value kept again replaces the one kept`, async () => {
        // Given - a keychain
        const keychain = laid();

        // When - one item is kept twice
        await kept(keychain, ['vault.deploy-token'], 'first');
        await kept(keychain, ['vault.deploy-token'], 'second');
        const held = await opened(keychain, 'vault.deploy-token');

        // Then - it holds the second
        expect(held).toBe('second');
    });

    test(`${title}: an item never kept, or dropped, is not opened, and dropping it again is no error`, async () => {
        // Given - a keychain beside the items of other services
        const keychain = laid();

        // When - the item is opened before it is kept, then kept, dropped twice, and opened
        const before = await opened(keychain, 'vault.deploy-token');
        await kept(keychain, ['vault.deploy-token'], 'mine');
        await keychain.drop(context, 'vault.deploy-token');
        await keychain.drop(context, 'vault.deploy-token');
        const after = await opened(keychain, 'vault.deploy-token');

        // Then - neither opening read a value, and no item of another service was reached
        expect([before, after]).toStrictEqual([undefined, undefined]);
        expect(untouched(keychain)).toStrictEqual(whole);
    });

    test(`${title}: forgetting takes every item of the program's service, says how many, and no item of another`, async () => {
        // Given - a keychain holding three items of the program beside the items of other services
        const keychain = laid();
        await kept(keychain, ['vault.deploy-token', 'vault.npm', 'vault.key']);

        // When - it is forgotten twice
        const first = await keychain.forget(context);
        const second = await keychain.forget(context);
        const left = await opened(keychain, 'vault.npm');

        // Then - three went, then none, none opens, and no item of another service was reached
        expect([first, second, left]).toStrictEqual([3, 0, undefined]);
        expect(untouched(keychain)).toStrictEqual(whole);
    });

    test(`${title}: a locked keychain keeps and opens nothing, answers no empty item, and changes nothing it holds`, async () => {
        // Given - a keychain holding one item of the program, then locked
        const keychain = laid();
        await kept(keychain, ['vault.deploy-token'], 'mine');
        keychain.locked = true;

        // When - a value is kept and an item opened while it is locked, then both are opened unlocked
        const refused = await kept(keychain, ['vault.npm'])
            .then(() => 'kept')
            .catch(() => 'refused');
        const locked = await opened(keychain, 'vault.deploy-token');
        keychain.locked = false;
        const after = [
            await opened(keychain, 'vault.deploy-token'),
            await opened(keychain, 'vault.npm'),
        ];

        // Then - nothing was kept or opened locked, the item kept before is whole, and no other was reached
        expect([refused, locked]).toStrictEqual(['refused', undefined]);
        expect(after).toStrictEqual(['mine', undefined]);
        expect(untouched(keychain)).toStrictEqual(whole);
    });

    test(`${title}: a locked keychain still lets the program's items go, as macOS deletes from one, and no other`, async () => {
        // Given - a keychain holding two items of the program, then locked
        const keychain = laid();
        await kept(keychain, ['vault.deploy-token', 'vault.npm']);
        keychain.locked = true;

        // When - one is dropped and the rest forgotten while it is locked, then both are opened unlocked
        await keychain.drop(context, 'vault.deploy-token');
        const forgotten = await keychain.forget(context);
        keychain.locked = false;
        const after = [
            await opened(keychain, 'vault.deploy-token'),
            await opened(keychain, 'vault.npm'),
        ];

        // Then - one was forgotten, neither is there, and no item of another service was reached
        expect([forgotten, ...after]).toStrictEqual([1, undefined, undefined]);
        expect(untouched(keychain)).toStrictEqual(whole);
    });
});
