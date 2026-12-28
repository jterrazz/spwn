import { planning } from '../../../../../kernel/call/planning.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { device } from '../../../../device/__tests__/device/lines.ts';
import { ask, code, thrown } from '../../../../device/__tests__/device/mac.ts';
import type { Files } from '../../../../system/contract/files.ts';
import { newMac, pairing, started } from '../../../__tests__/engine/devices/mac.ts';
import { keptIn } from '../../../composition.ts';
import type { Standing } from '../../../internal/infrastructure/devices/devices.ts';

const context = background();

// value: a file of the device key with its last byte changed.
function altered(file: Uint8Array | undefined): Uint8Array {
    const changed = Uint8Array.from(file ?? []);
    changed[changed.length - 1] = (changed.at(-1) ?? 0) === 0 ? 1 : 0;
    return changed;
}

// value: the file of the wrapping as it stands, a file at 0600 of the user given, for an engine run by the user 501.
function standing(uid: number): () => Promise<Standing> {
    return async () => ({
        owner: 501,
        stat: { dev: 1n, ino: 1n, kind: 'file', mode: 0o10_0600, nlink: 1, size: 2, uid },
    });
}

describe('key', () => {
    test('no read and no plan makes the key of a Mac that holds none, and a signature is refused', async () => {
        // Given - a Mac whose folder of state holds no device key, and each call that acts on nothing
        const mac = newMac();
        const calls = [
            [planning(context), 'devices.pair', { channels: '', key: device(), name: 'phone' }],
            [planning(context), 'devices.link', { name: 'mini' }],
            [planning(context), 'devices.forget', { device: 'phone' }],
            [context, 'devices.list', {}],
            [context, 'devices.show', {}],
            [context, 'devices.show', { device: 'phone' }],
        ] as const;

        // When - each is asked, a stranger says hello, and a message is to be signed
        const said: string[] = [];
        for (const [asking, name, input] of calls) {
            const { error } = await ask(mac.brick.calls, asking, name, input);
            said.push(code(error));
        }
        const hello = await thrown(async () => await mac.brick.recognize(context, device()));
        const signed = await thrown(async () => await mac.brick.sign(context, Uint8Array.of(1)));

        // Then - each answered or was refused as it should be, no key was made, and no file written
        expect([...said, hello, signed]).toStrictEqual([
            '',
            'device.door-closed',
            'device.unknown',
            '',
            '',
            'device.unknown',
            'device.unpaired',
            'device.no-key',
        ]);
        expect([mac.enclave.made, mac.file.writes]).toStrictEqual([0, 0]);
    });

    test('a Mac with no file of its key makes one key in its enclave, keeps its wrapping, and signs by it', async () => {
        // Given - a Mac whose folder of state holds no device key
        const mac = newMac();
        const message = new TextEncoder().encode('hello from this Mac');

        // When - its key is asked twice, and a message signed
        const first = await mac.brick.own(context);
        const second = await mac.brick.own(context);
        const [line, signature] = await mac.brick.sign(context, message);

        // Then - one key was made, its file written once, and the signature is the key's own
        expect([
            mac.enclave.made,
            mac.file.writes,
            first === second,
            line === first,
            line.startsWith('ecdsa-sha2-nistp256 AAAA'),
            mac.brick.proves(line, message, signature),
        ]).toStrictEqual([1, 1, true, true, true, true]);
    });

    test('a key asked twice at once, beside a pairing that needs it, is one key that one asking made', async () => {
        // Given - a Mac whose folder of state holds no device key
        const mac = newMac();
        const asking = async (): Promise<unknown> => {
            const { out } = await ask(mac.brick.calls, context, 'devices.key', {});
            return out;
        };

        // When - its key is asked twice and a phone paired, all at once
        const [first, second, paired] = await Promise.all([
            asking(),
            asking(),
            pairing(mac, 'phone'),
        ]);

        // Then - one key was made and written once, both answered it, and one alone says it made it
        const key = await mac.brick.own(context);
        expect([first, second]).toMatchObject([
            { key, made: true },
            { key, made: false },
        ]);
        expect([mac.enclave.made, mac.file.writes, paired]).toStrictEqual([1, 1, '']);
    });

    test('an engine opened again finds the same key by its file, and makes none', async () => {
        // Given - a Mac that made its key, then its engine quit and opened again
        const mac = newMac();
        const before = await mac.brick.own(context);
        const again = started(mac);

        // When - the key is asked of the engine opened again
        const after = await again.brick.own(context);

        // Then - it is the same key, and no second one was made or written
        expect([after === before, mac.enclave.made, mac.file.writes]).toStrictEqual([true, 1, 1]);
    });

    test('a wrapping altered by one byte is no key, and no key is made in its place', async () => {
        // Given - a Mac that made its key, whose file then has one byte of its wrapping changed
        const mac = newMac();
        await mac.brick.own(context);
        const changed = altered(mac.file.held);
        mac.file.held = changed;
        const again = started(mac);

        // When - the key is asked, and a message signed
        const refused = [
            await thrown(async () => await again.brick.own(context)),
            await thrown(async () => await again.brick.sign(context, Uint8Array.of(1))),
        ];

        // Then - this Mac holds no device key, no key was made, and the file is as it was left
        expect([refused, mac.enclave.made, mac.file.writes, mac.file.held]).toStrictEqual([
            ['device.no-key', 'device.no-key'],
            1,
            1,
            changed,
        ]);
    });

    test('the wrapping of another key under the name of the first is no key', async () => {
        // Given - a Mac that made its key, and the wrapping of a second key laid in its file under the first one's sum
        const mac = newMac();
        await mac.brick.own(context);
        const other = await mac.enclave.create();
        const kept = mac.file.held ?? new Uint8Array();
        const second = 'value' in other ? other.value : new Uint8Array();
        const length = new Uint8Array(4);
        new DataView(length.buffer).setUint32(0, second.length);
        mac.file.held = Uint8Array.from([...kept.subarray(0, 32), ...length, ...second]);
        const again = started(mac);

        // When - the key is asked
        const refused = await thrown(async () => await again.brick.own(context));

        // Then - it is refused, and nothing was written over the file
        expect([refused, second.length > 32, mac.file.writes]).toStrictEqual([
            'device.no-key',
            true,
            1,
        ]);
    });

    test('a wrapping grown by bytes after it is no key, and no key is made in its place', async () => {
        // Given - a Mac that made its key, whose file then has one byte appended
        const mac = newMac();
        await mac.brick.own(context);
        const grown = Uint8Array.from([...(mac.file.held ?? []), 0]);
        mac.file.held = grown;
        const again = started(mac);

        // When - the key is asked
        const refused = await thrown(async () => await again.brick.own(context));

        // Then - it is refused, no key was made, and the file is as it was left
        expect([refused, mac.enclave.made, mac.file.held]).toStrictEqual([
            'device.no-key',
            1,
            grown,
        ]);
    });

    test('a signature its enclave refuses is no key', async () => {
        // Given - a Mac that made its key, whose enclave then refuses to sign
        const mac = newMac();
        await mac.brick.own(context);
        mac.enclave.signs = false;

        // When - a message is signed
        const refused = await thrown(async () => await mac.brick.sign(context, Uint8Array.of(1)));

        // Then - it is refused as no key
        expect(refused).toBe('device.no-key');
    });

    test('a file cut short of its wrapping is no key', async () => {
        // Given - a Mac whose file of the device key holds a sum and nothing after it
        const mac = newMac();
        mac.file.held = new Uint8Array(32);

        // When - the key is asked
        const refused = await thrown(async () => await mac.brick.own(context));

        // Then - it is refused, and no key was made
        expect([refused, mac.enclave.made]).toStrictEqual(['device.no-key', 0]);
    });

    test("a file of the key at 0600 that is another account's is no key, and nothing is written over it", async () => {
        // Given - the file of the wrapping, closed at 0600, whose owner is another account than the engine's
        const writes: Uint8Array[] = [];
        const kept = keptIn(
            async () =>
                await Promise.resolve({
                    read: async () =>
                        await Promise.resolve({
                            bytes: Uint8Array.of(1, 2, 3),
                            mode: 0o600,
                            owner: 502,
                            seen: { sum: 'held', there: true },
                        }),
                    write: async (
                        _context: unknown,
                        _name: string,
                        put: { readonly data: Uint8Array },
                    ) => {
                        writes.push(put.data);
                        await Promise.resolve();
                    },
                }),
            async () =>
                await Promise.resolve({
                    owner: 501,
                    stat: {
                        dev: 1n,
                        ino: 2n,
                        kind: 'file',
                        mode: 0o10_0600,
                        nlink: 1,
                        size: 3,
                        uid: 502,
                    },
                }),
        );

        // When - the wrapping is read, and written
        const refused = [
            await thrown(async () => await kept.read(context)),
            await thrown(async () => {
                await kept.lay(context, Uint8Array.of(4));
            }),
        ];

        // Then - both are refused as no key, and nothing was written
        expect([refused, writes]).toStrictEqual([['device.no-key', 'device.no-key'], []]);
    });

    test('a system with no enclave holds no device key, keeps nothing, and pairs no device', async () => {
        // Given - a Mac whose door answers that it has no enclave, as on Linux
        const mac = newMac();
        mac.enclave.none = true;

        // When - its key is asked, and a phone paired
        const refused = [
            await thrown(async () => await mac.brick.own(context)),
            await pairing(mac, 'phone'),
        ];

        // Then - it holds no device key, wrote nothing, and its owner was never asked
        expect([refused, mac.file.writes, mac.enclave.asked]).toStrictEqual([
            ['device.no-key', 'device.no-key'],
            0,
            [],
        ]);
    });

    test('a file of the wrapping at 0600 that another user owns is no key, and nothing is written over it', async () => {
        // Given - the file of the wrapping read whole, at 0600, owned by the user 502 while the engine runs as 501, then by 501
        const writes: string[] = [];
        const files = (owner: number) => async (): Promise<Pick<Files, 'read' | 'write'>> => ({
            read: async () => ({
                bytes: Uint8Array.of(4, 5),
                mode: 0o600,
                owner,
                seen: { sum: 'seen', there: true },
            }),
            write: async (_, name) => {
                writes.push(name);
            },
        });
        const another = keptIn(files(502), standing(502));
        const own = keptIn(files(501), standing(501));

        // When - the wrapping is read and written in each case
        const answered = [
            await thrown(async () => await another.read(context)),
            await thrown(async () => {
                await another.lay(context, Uint8Array.of(6));
            }),
            [...((await own.read(context)) ?? [])],
        ];

        // Then - another user's file is refused both ways and never written; the owner's own is read
        expect([answered, writes]).toStrictEqual([['device.no-key', 'device.no-key', [4, 5]], []]);
    });
});
