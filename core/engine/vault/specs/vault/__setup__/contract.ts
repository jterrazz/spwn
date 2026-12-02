import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Keychain } from '../../../composition.ts';

// value: the keychain as a proof reaches it beside the vault: the items it lays for other programs, read back, and the
// lock it closes.
export type Ground = {
    readonly holds: (service: string, item: string) => Promise<Uint8Array | undefined>;
    readonly lay: (service: string, item: string, value: Uint8Array) => Promise<void>;
    readonly lock: () => Promise<void>;
    readonly unlock: () => Promise<void>;
};

export type Opened = readonly [keychain: Keychain, ground: Ground];

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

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
function values(): readonly Uint8Array[] {
    return [
        encoder.encode('a'),
        encoder.encode('with a space'),
        encoder.encode('one\nline\nmore\n'),
        encoder.encode(String.raw`a "quote" and a 'quote' and a \`),
        Uint8Array.of(0, 1, 2, 0),
        encoder.encode('clé ключ 鍵'),
        noise(1500),
    ];
}

async function opened(keychain: Keychain, item: string): Promise<string | undefined> {
    try {
        return decoder.decode((await keychain.open(context, item)).reveal());
    } catch {
        return undefined;
    }
}

async function laid(ground: Ground, others: readonly string[]): Promise<void> {
    for (const service of others) {
        await ground.lay(service, 'vault.deploy-token', encoder.encode(`kept by ${service}`));
    }
}

// value: what each other service holds of the item laid for it, for a proof to read it untouched.
async function untouched(ground: Ground, others: readonly string[]): Promise<readonly string[]> {
    const held: string[] = [];
    for (const service of others) {
        const value = await ground.holds(service, 'vault.deploy-token');
        held.push(value === undefined ? `${service}: gone` : decoder.decode(value));
    }
    return held;
}

function keptBy(others: readonly string[]): readonly string[] {
    return others.map((service) => `kept by ${service}`);
}

// invariant: every adapter of the vault's keychain passes this suite, the fake included: a value of any byte is kept and
// opened whole, kept again replaced, dropped, and forgotten with every item of the program's service; an item of
// another service, those of others the opener names, the released Spwn's among them, is never read, written nor
// taken; and a locked keychain refuses to keep or open, never answering an empty item, yet lets the program's own
// items go, as macOS does.
export function keychainContract(
    title: string,
    others: readonly string[],
    open: () => Promise<Opened>,
): void {
    test(`${title}: a value of any byte is kept and opened whole`, async () => {
        // Given - a keychain beside the items of other services
        const [keychain, ground] = await open();
        await laid(ground, others);

        // When - each value is kept under an item of its own, then opened
        const read: Uint8Array[] = [];
        for (const [at, plain] of values().entries()) {
            const item = `vault.value-${String.fromCodePoint(97 + at)}`;
            await keychain.keep(context, item, hold(item, plain));
            read.push((await keychain.open(context, item)).reveal() ?? new Uint8Array());
        }

        // Then - each is read whole, and no item of another service was reached
        expect(read).toStrictEqual([...values()]);
        expect(await untouched(ground, others)).toStrictEqual(keptBy(others));
    });

    test(`${title}: a value kept again replaces the one kept`, async () => {
        // Given - a keychain
        const [keychain] = await open();

        // When - one item is kept twice
        await keychain.keep(context, 'vault.deploy-token', hold('x', encoder.encode('first')));
        await keychain.keep(context, 'vault.deploy-token', hold('x', encoder.encode('second')));

        // Then - it holds the second
        expect(await opened(keychain, 'vault.deploy-token')).toBe('second');
    });

    test(`${title}: an item never kept, or dropped, is not opened, and dropping it again is no error`, async () => {
        // Given - a keychain beside the items of other services
        const [keychain, ground] = await open();
        await laid(ground, others);

        // When - the program's item is opened before it is kept, then kept, dropped twice, and opened
        const before = await opened(keychain, 'vault.deploy-token');
        await keychain.keep(context, 'vault.deploy-token', hold('x', encoder.encode('mine')));
        await keychain.drop(context, 'vault.deploy-token');
        await keychain.drop(context, 'vault.deploy-token');
        const after = await opened(keychain, 'vault.deploy-token');

        // Then - neither opening read a value, and no item of another service was reached
        expect([before, after]).toStrictEqual([undefined, undefined]);
        expect(await untouched(ground, others)).toStrictEqual(keptBy(others));
    });

    test(`${title}: forgetting takes every item of the program's service, says how many, and no item of another`, async () => {
        // Given - a keychain holding three items of the program beside the items of other services
        const [keychain, ground] = await open();
        await laid(ground, others);
        for (const item of ['vault.deploy-token', 'vault.npm', 'vault.key']) {
            await keychain.keep(context, item, hold(item, encoder.encode('v')));
        }

        // When - it is forgotten twice
        const first = await keychain.forget(context);
        const second = await keychain.forget(context);

        // Then - three went, then none, none opens, and no item of another service was reached
        expect([first, second, await opened(keychain, 'vault.npm')]).toStrictEqual([3, 0, undefined]);
        expect(await untouched(ground, others)).toStrictEqual(keptBy(others));
    });

    test(`${title}: a locked keychain keeps and opens nothing, answers no empty item, and changes nothing it holds`, async () => {
        // Given - a keychain holding one item of the program, then locked
        const [keychain, ground] = await open();
        await laid(ground, others);
        await keychain.keep(context, 'vault.deploy-token', hold('x', encoder.encode('mine')));
        await ground.lock();

        // When - a value is kept and an item opened while it is locked, then both are opened unlocked
        const kept = await keychain.keep(context, 'vault.npm', hold('x', encoder.encode('v'))).then(
            () => 'kept',
            () => 'refused',
        );
        const locked = await opened(keychain, 'vault.deploy-token');
        await ground.unlock();

        // Then - nothing was kept or opened locked, and the item kept before is whole
        expect([kept, locked]).toStrictEqual(['refused', undefined]);
        expect(await opened(keychain, 'vault.deploy-token')).toBe('mine');
        expect(await opened(keychain, 'vault.npm')).toBeUndefined();
        expect(await untouched(ground, others)).toStrictEqual(keptBy(others));
    });

    test(`${title}: a locked keychain still lets the program's items go, as macOS deletes from one, and no other`, async () => {
        // Given - a keychain holding two items of the program, then locked
        const [keychain, ground] = await open();
        await laid(ground, others);
        for (const item of ['vault.deploy-token', 'vault.npm']) {
            await keychain.keep(context, item, hold(item, encoder.encode('v')));
        }
        await ground.lock();

        // When - one is dropped and the rest forgotten while it is locked, then both are opened unlocked
        await keychain.drop(context, 'vault.deploy-token');
        const forgotten = await keychain.forget(context);
        await ground.unlock();

        // Then - one was forgotten, neither is there, and no item of another service was reached
        expect(forgotten).toBe(1);
        expect([
            await opened(keychain, 'vault.deploy-token'),
            await opened(keychain, 'vault.npm'),
        ]).toStrictEqual([undefined, undefined]);
        expect(await untouched(ground, others)).toStrictEqual(keptBy(others));
    });
}
