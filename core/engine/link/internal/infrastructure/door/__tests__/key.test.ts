import type { Socket } from 'node:net';
import type { Negotiated } from 'ssh2';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { dial } from '../dial.ts';
import { answer } from '../door.ts';
import type { Door } from '../door.ts';
import { agreed, algorithms, signing } from '../key.ts';
import { book, Held, outcome, pair, rekey, turns } from './__setup__/held.ts';
import type { Mode } from './__setup__/held.ts';
import { ecdhInit, ecdhReplyType, kexInit, newKeys, Raw } from './__setup__/raw.ts';
import { served } from './__setup__/served.ts';

// value: a door of the proof, `mini`, that trusts `studio`, draws `drawn` as its challenge, tells what broke, and
// hands the cut of each connection's handshake limit to the proof, which no real clock waits on. It reads mini's key
// at each connection, as it is then.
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
        get key() {
            return mini.key;
        },
        recognize: book(studio),
    };
}

async function reached(door: Door, studio: Held, mini: Held): Promise<string> {
    const context = background();
    const [near, far] = await pair();
    const answered = outcome(answer(door, context, far));
    const way = await dial(context, near, studio.key, mini.fingerprint);
    const drawn = Buffer.from(await way.challenge(context)).toString();
    way.close();
    await answered;
    return drawn;
}

// value: a client of the proof that asked the key exchange of `door`, whose key `mini` now holds back its signature.
async function pending(
    door: Door,
    mini: Held,
): Promise<{ answered: Promise<unknown>; client: Raw }> {
    const [near, far] = await pair();
    const answered = outcome(answer(door, background(), far));
    const client = new Raw(near);
    const asked = mini.asked();
    client.send(kexInit());
    client.send(ecdhInit());
    await asked;
    return { answered, client };
}

// value: what the patch of ssh2 says when a packet of the key exchange comes while the host key signs; a second KEXINIT
// never reaches the patch's guard, since ssh2 refuses it itself, in its own words, one step before.
const patched = 'Received a key exchange packet while the host key signs';

// value: the words the enclave's failure says, as the proof's key words it.
const enclaveBroke = 'the enclave broke while it signed';

// invariant: the door's host key signs the key exchange by a Promise, as the device key does (plan amendment 52): a
// signature still pending holds that connection alone, within its handshake limit, and whatever the key answers, or
// fails to, ends that connection and never the engine nor another.
describe('key', () => {
    // invariant: the link's lists are its own, every one set, and its one key exchange is `curve25519-sha256`, the
    // RFC 8731 name alone (plan amendment 12, condition 4).
    test('the link speaks curve25519-sha256 alone, and sets every list itself', () => {
        // Given - the key type the door signs with

        // When - the link's lists are read
        const lists = algorithms(signing());

        // Then - each is the link's own
        expect(lists).toStrictEqual({
            cipher: ['aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
            compress: ['none'],
            hmac: ['hmac-sha2-256-etm@openssh.com', 'hmac-sha2-512-etm@openssh.com'],
            kex: ['curve25519-sha256'],
            serverHostKey: ['ecdsa-sha2-nistp256'],
        });
    });

    // invariant: a link stands only on a tuple its lists allow (plan amendment 12, condition 6): whatever ssh2 says it
    // negotiated, a tuple with one part outside the lists is refused.
    test.each<[string, Partial<Negotiated>, boolean]>([
        ['the tuple of the lists', {}, true],
        ['the post-quantum exchange', { kex: 'mlkem768x25519-sha256' }, false],
        ["libssh's name of the exchange", { kex: 'curve25519-sha256@libssh.org' }, false],
        ['another host key', { serverHostKey: 'ssh-ed25519' }, false],
        [
            'chacha20 one way',
            { cs: { cipher: 'chacha20-poly1305@openssh.com', compress: 'none', mac: '' } },
            false,
        ],
        [
            'compression the other way',
            { sc: { cipher: 'aes128-gcm@openssh.com', compress: 'zlib', mac: '' } },
            false,
        ],
        [
            'a MAC outside the list',
            { sc: { cipher: 'aes128-gcm@openssh.com', compress: 'none', mac: 'hmac-sha1' } },
            false,
        ],
    ])('a link negotiated on %s stands: %p', (_name, changed, stands) => {
        // Given - a tuple of the lists, with the case's part changed
        const negotiated: Negotiated = {
            cs: { cipher: 'aes256-gcm@openssh.com', compress: 'none', mac: '' },
            kex: 'curve25519-sha256',
            sc: { cipher: 'aes256-gcm@openssh.com', compress: 'none', mac: '' },
            serverHostKey: 'ecdsa-sha2-nistp256',
            ...changed,
        };

        // When - it is judged against the lists
        const judged = agreed(negotiated, signing());

        // Then - it stands only when every part is of the lists
        expect(judged).toBe(stands);
    });

    test('a signature that never comes closes its connection alone, at the handshake limit', async () => {
        // Given - a door whose key holds back the signature of a first connection
        const context = background();
        const [mini, studio] = [new Held(), new Held()];
        const cuts: (() => void)[] = [];
        const door = doorOf(mini, studio, [], cuts);
        mini.mode = 'hangs';
        const [stalledNear, stalledFar] = await pair();
        const asked = mini.asked();
        const stalled = outcome(answer(door, context, stalledFar));
        const stalledDial = outcome(dial(context, stalledNear, studio.key, mini.fingerprint));
        await asked;
        mini.mode = 'signs';

        // When - a second connection is answered while the first waits, then the first one's limit is reached
        const first = await reached(door, studio, mini);
        cuts[0]?.();
        const [door1, dialer1] = [await stalled, await stalledDial];
        const second = await reached(door, studio, mini);
        mini.release();

        // Then - the waiting connection alone was closed, on both ends, and the door answered before and after it
        expect({ first, second }).toStrictEqual({ first: 'drawn', second: 'drawn' });
        expect(door1).toBeInstanceOf(Error);
        expect(dialer1).toBeInstanceOf(Error);
    });

    test.each<[Mode, boolean]>([
        ['rejects', true],
        ['throws', true],
        ['garbage', false],
    ])('a key that %s while it signs closes that connection alone', async (mode, told) => {
        // Given - a door whose key breaks, in its way, when it signs
        const context = background();
        const [mini, studio] = [new Held(), new Held()];
        const broke: Error[] = [];
        const door = doorOf(mini, studio, broke, []);
        mini.mode = mode;
        const [near, far] = await pair();

        // When - a dialer reaches it, then another once the key signs again
        const answered = outcome(answer(door, context, far));
        const dialed = await outcome(dial(context, near, studio.key, mini.fingerprint));
        const ended = await answered;
        mini.mode = 'signs';
        const next = await reached(door, studio, mini);

        // Then - that connection ended on both sides, what broke in the enclave was told, and the next was answered
        expect(dialed).toBeInstanceOf(Error);
        expect(ended).toBeInstanceOf(Error);
        expect(broke.some((error) => error.message.includes(enclaveBroke))).toBe(told);
        expect(next).toBe('drawn');
    });

    test.each([
        ['NEWKEYS', newKeys, patched],
        ['a second KEXINIT', kexInit, 'Received extra KEXINIT during handshake'],
        ['a second KEXECDH_INIT', ecdhInit, patched],
    ])(
        '%s while the host key signs is fatal and no reply is written',
        async (_name, extra, said) => {
            // Given - two clients that asked the key exchange of a door whose key holds back its signature
            const [mini, studio] = [new Held(), new Held()];
            const door = doorOf(mini, studio, [], []);
            mini.mode = 'hangs';
            const early = await pending(door, mini);

            // When - the first sends one more packet of the exchange before the signature, the second waits for it
            early.client.send(extra());
            await early.client.closed;
            mini.release();
            await turns(10);
            const ended = await early.answered;
            const waited = await pending(door, mini);
            mini.release();
            await waited.client.wrote(ecdhReplyType);
            const control = waited.client.types();
            waited.client.end();
            await waited.answered;

            // Then - the first connection ended with no reply written, for the reason the case names, and the second was answered
            expect(ended).toBeInstanceOf(Error);
            expect(ended instanceof Error ? ended.message : '').toContain(said);
            expect(early.client.types()).not.toContain(ecdhReplyType);
            expect(control).toContain(ecdhReplyType);
        },
    );

    test('a hang-up while the host key signs writes and throws nothing', async () => {
        // Given - a door whose key holds back its signature, on a socket that counts writes after it is destroyed
        const context = background();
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
        const answered = outcome(answer(door, context, far));
        const asked = mini.asked();
        const dialed = outcome(dial(context, near, studio.key, mini.fingerprint));
        await asked;
        await turns(5);
        const open = !far.destroyed;

        // When - the dialer hangs up, then the signature comes
        near.destroy();
        const ends = [await answered, await dialed];
        mini.release();
        await turns(20);

        // Then - open while the key signed, then ended on both sides, with nothing written, thrown or told after
        expect(open).toBe(true);
        expect(ends.every((end) => end instanceof Error)).toBe(true);
        expect({ errors, late, told }).toStrictEqual({ errors: [], late: 0, told: [] });
    });

    test('a rekey signs through the same path', async () => {
        // Given - a link whose key exchange the door's key signed once
        const context = background();
        const [mini, studio] = [new Held(), new Held()];
        const door = doorOf(mini, studio, [], []);
        const [near, far] = await pair();
        const answered = outcome(answer(door, context, far));
        const way = await dial(context, near, studio.key, mini.fingerprint);
        const before = mini.signed;

        // When - the dialer asks a new key exchange
        rekey(way.conn);
        for (let turn = 0; turn < 200 && mini.signed < 2; turn += 1) {
            await turns(1);
        }
        const drawn = Buffer.from(await way.challenge(context)).toString();
        way.close();
        await answered;

        // Then - the door's key signed it too, and the link still answered
        expect({ after: mini.signed, before, drawn }).toStrictEqual({
            after: 2,
            before: 1,
            drawn: 'drawn',
        });
    });

    // invariant: what the host key resolves is a signature or it is nothing: a Promise that resolves anything else ends
    // that connection with the patch's own words, never a key exchange finished on garbage; and a signature that comes
    // after the hang-up finishes nothing, so no key exchange runs on a connection already closed.
    test('a host key that resolves no signature ends its connection', async () => {
        // Given - ssh2's server whose host key resolves a string
        const held = new Held();
        const { client, probe } = await served(held, async () => await Promise.resolve('nonsense'));

        // When - a client asks the key exchange
        for (let turn = 0; turn < 2000 && probe.errors.length === 0; turn += 1) {
            await turns(1);
        }
        client.end();

        // Then - the server ended it for that, and signed once
        expect(probe.errors.join(' ')).toContain('the host key resolved no signature');
        expect(probe.signs).toBe(1);
    });

    test('a signature that comes after the hang-up finishes no key exchange and signs nothing more', async () => {
        // Given - ssh2's server whose host key signs only when it is told, and a client that asked the exchange
        const held = new Held();
        const release = Promise.withResolvers<Buffer>();
        const { closed, near, probe } = await served(held, async () => await release.promise);
        for (let turn = 0; turn < 2000 && probe.signs === 0; turn += 1) {
            await turns(1);
        }

        // When - the client hangs up, then, once the server saw it, the signature comes
        near.destroy();
        await closed;
        release.resolve(Buffer.from('a signature'));
        await turns(50);

        // Then - the host key signed once, the exchange was never finished, and nothing was thrown
        expect({
            errors: probe.errors,
            finished: probe.finished,
            signs: probe.signs,
        }).toStrictEqual({ errors: [], finished: 0, signs: 1 });
    });
});
