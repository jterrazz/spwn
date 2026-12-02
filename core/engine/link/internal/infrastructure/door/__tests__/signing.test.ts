import type { Socket } from 'node:net';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { dial } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { book, Held, pair, turns } from './__setup__/held.ts';
import type { Mode } from './__setup__/held.ts';
import { ecdhInit, ecdhReplyType, kexInit, newKeys, Raw } from './__setup__/raw.ts';

// value: a door of the proof, `mini`, that trusts `studio`, draws `drawn` as its challenge, tells what broke, and
// hands the cut of each connection's handshake limit to the proof, which no real clock waits on.
function doorOf(mini: Held, studio: Held, told: Error[], cuts: (() => void)[]): Door {
    return {
        after: (_after, cut) => {
            cuts.push(cut);
            return () => undefined;
        },
        broke: (error) => {
            told.push(error);
        },
        challenge: async () => await Promise.resolve(Buffer.from('drawn')),
        key: mini.key,
        recognize: book(studio),
    };
}

async function failed(promise: Promise<unknown>): Promise<unknown> {
    return await promise.then(
        () => undefined,
        (error: unknown) => error,
    );
}

async function reached(door: Door, studio: Held, mini: Held): Promise<string> {
    const [near, far] = await pair();
    const answered = failed(answer(door, background(), far));
    const way = await dial(background(), near, studio.key, mini.fingerprint);
    const drawn = Buffer.from(await way.challenge(background())).toString();
    way.close();
    await answered;
    return drawn;
}

// invariant: the door's host key signs the key exchange by a Promise, as the device key does (plan amendment 52): a
// signature still pending holds that connection alone, within its handshake limit, and whatever the key answers, or
// fails to, ends that connection and never the engine nor another.
describe('signing', () => {
    test('a signature that never comes closes its connection alone, at the handshake limit', async () => {
        const [mini, studio] = [new Held(), new Held()];
        const told: Error[] = [];
        const cuts: (() => void)[] = [];
        const door = doorOf(mini, studio, told, cuts);
        mini.mode = 'hangs';
        const [stalledNear, stalledFar] = await pair();
        const asked = mini.asked();
        const stalled = failed(answer(door, background(), stalledFar));
        const stalledDial = failed(dial(background(), stalledNear, studio.key, mini.fingerprint));
        await asked;
        mini.mode = 'signs';
        expect(await reached(door, studio, mini)).toBe('drawn');
        cuts[0]?.();
        expect(await stalled).toBeInstanceOf(Error);
        expect(await stalledDial).toBeInstanceOf(Error);
        expect(await reached(door, studio, mini)).toBe('drawn');
        mini.release();
    });

    test.each<Mode>(['rejects', 'throws', 'garbage'])(
        'a key that %s while it signs closes that connection alone',
        async (mode) => {
            const [mini, studio] = [new Held(), new Held()];
            const told: Error[] = [];
            const door = doorOf(mini, studio, told, []);
            mini.mode = mode;
            const [near, far] = await pair();
            const answered = failed(answer(door, background(), far));
            expect(await failed(dial(background(), near, studio.key, mini.fingerprint))).toBeInstanceOf(Error);
            expect(await answered).toBeInstanceOf(Error);
            if (mode !== 'garbage') {
                expect(told.map((error) => error.message).join('\n')).toContain(
                    'the enclave broke while it signed',
                );
            }
            mini.mode = 'signs';
            expect(await reached(door, studio, mini)).toBe('drawn');
        },
    );

    test.each([
        ['NEWKEYS', newKeys],
        ['a second KEXINIT', kexInit],
        ['a second KEXECDH_INIT', ecdhInit],
    ])('%s while the host key signs is fatal and no reply is written', async (_name, extra) => {
        const [mini, studio] = [new Held(), new Held()];
        const door = doorOf(mini, studio, [], []);
        mini.mode = 'hangs';
        const [near, far] = await pair();
        const answered = failed(answer(door, background(), far));
        const client = new Raw(near);
        const asked = mini.asked();
        client.send(kexInit());
        client.send(ecdhInit());
        await asked;
        client.send(extra());
        await client.closed;
        expect(await answered).toBeInstanceOf(Error);
        mini.release();
        await turns(10);
        expect(client.types()).not.toContain(ecdhReplyType);

        const [againNear, againFar] = await pair();
        const again = failed(answer(door, background(), againFar));
        const control = new Raw(againNear);
        const signing = mini.asked();
        control.send(kexInit());
        control.send(ecdhInit());
        await signing;
        mini.release();
        await turns(20);
        expect(control.types()).toContain(ecdhReplyType);
        control.end();
        await again;
    });

    test('a hang-up while the host key signs writes and throws nothing', async () => {
        const [mini, studio] = [new Held(), new Held()];
        const told: Error[] = [];
        const door = doorOf(mini, studio, told, []);
        mini.mode = 'hangs';
        const [near, far] = await pair();
        const errors: Error[] = [];
        far.on('error', (error: Error) => {
            errors.push(error);
        });
        let late = 0;
        const write = far.write.bind(far);
        Object.assign(far, {
            write: (...asked: Parameters<Socket['write']>): boolean => {
                late += far.destroyed ? 1 : 0;
                return write(...asked);
            },
        });
        const answered = failed(answer(door, background(), far));
        const asked = mini.asked();
        const dialed = failed(dial(background(), near, studio.key, mini.fingerprint));
        await asked;
        await turns(5);
        expect(far.destroyed).toBe(false);
        near.destroy();
        expect(await answered).toBeInstanceOf(Error);
        expect(await dialed).toBeInstanceOf(Error);
        mini.release();
        await turns(20);
        expect(late).toBe(0);
        expect(errors).toEqual([]);
        expect(told).toEqual([]);
    });

    test('a rekey signs through the same path', async () => {
        const [mini, studio] = [new Held(), new Held()];
        const door = doorOf(mini, studio, [], []);
        const [near, far] = await pair();
        const answered = failed(answer(door, background(), far));
        const way = await dial(background(), near, studio.key, mini.fingerprint);
        expect(mini.signed).toBe(1);
        await new Promise<void>((resolve, reject) => {
            way.conn.rekey((error) => {
                if (error === undefined) {
                    resolve();
                    return;
                }
                reject(error);
            });
        });
        await turns(10);
        expect(mini.signed).toBe(2);
        expect(Buffer.from(await way.challenge(background())).toString()).toBe('drawn');
        way.close();
        await answered;
    });
});
