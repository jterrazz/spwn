import { compose } from '@spwn/core/engine/device';
import type { Head } from '@spwn/core/engine/device';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { guest, guestMarker } from '@spwn/test/bin';
import { settled } from '@spwn/test/double';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// value: how many keys of each kind the real ssh-keygen makes for one run.
const made = 24;

const context = given(background());

// value: a folder of the run's own, which every ssh-keygen of the run takes as its home.
const home = mkdtempSync('/tmp/device-ssh-keygen-');

afterAll(() => {
    rmSync(home, { force: true, recursive: true });
});

// value: what the real ssh-keygen answers, run by its pinned path with an environment given whole.
function sshKeygen(...args: readonly string[]): string {
    const ran = Bun.spawnSync(['/usr/bin/ssh-keygen', ...args], {
        cwd: home,
        env: { HOME: home, PATH: '/usr/bin:/bin' },
        stderr: 'ignore',
    });
    if (ran.exitCode !== 0) {
        throw new Error(`ssh-keygen ${args.join(' ')} exited ${String(ran.exitCode)}`);
    }
    return ran.stdout.toString();
}

function field(value: Buffer): Buffer {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(value.length);
    return Buffer.concat([length, value]);
}

function fingerprintOf(row: unknown): string {
    return typeof row === 'object' &&
        row !== null &&
        'fingerprint' in row &&
        typeof row.fingerprint === 'string'
        ? row.fingerprint
        : '';
}

// value: the device brick of a Mac with a key of its own made for the run, its owner accepting every ask.
function mac(): ReturnType<typeof compose> {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const { x, y } = publicKey.export({ format: 'jwk' });
    const point = Buffer.concat([
        Buffer.of(4),
        Buffer.from(x ?? '', 'base64url'),
        Buffer.from(y ?? '', 'base64url'),
    ]);
    const blob = Buffer.concat([
        field(Buffer.from('ecdsa-sha2-nistp256')),
        field(Buffer.from('nistp256')),
        field(point),
    ]);
    const line = `ecdsa-sha2-nistp256 ${blob.toString('base64')}`;
    let head: Head = { digest: '', generation: 0n };
    let kept = false;
    return compose({
        anchor: {
            read: async () => await Promise.resolve([head, kept] as const),
            write: async (_context, written) => {
                head = written;
                kept = true;
                await Promise.resolve();
            },
        },
        clock: { now: () => new Date() },
        families: () => ['machines'],
        key: {
            kept: async () => await Promise.resolve(line),
            make: async () => await Promise.resolve(false),
            public: async () => await Promise.resolve(line),
            sign: async (_context, message) =>
                await Promise.resolve(
                    Uint8Array.from(
                        sign('sha256', message, { dsaEncoding: 'der', key: privateKey }),
                    ),
                ),
        },
        presence: { ask: async () => await Promise.resolve('accepted' as const) },
        shelf: inProcess(),
    });
}

describe('fingerprint.guest', () => {
    afterEach(settled);

    test('the fingerprint of every key the real ssh-keygen makes is the one it prints', async () => {
        // Given - a marked throwaway guest, and keys of both kinds made by its ssh-keygen
        if (!guest(guestMarker)) {
            throw new Error(
                'refused: the real ssh-keygen runs for a proof on a marked throwaway guest alone',
            );
        }
        const kinds = [
            ['-t', 'ed25519'],
            ['-t', 'ecdsa', '-b', '256'],
        ] as const;
        const keys = kinds.flatMap((kind, at) =>
            Array.from({ length: made }, (_, n) => {
                const file = join(home, `key-${String(at)}-${String(n)}`);
                sshKeygen('-q', ...kind, '-N', '', '-C', `owner@device-${String(n)}`, '-f', file);
                return file;
            }),
        );

        // When - ssh-keygen prints each one's fingerprint, and the port pairs each
        const printed = keys.map(
            (file) => sshKeygen('-l', '-f', `${file}.pub`).split(/\s+/u)[1] ?? '',
        );
        const ported = await Promise.all(
            keys.map(async (file) => {
                const brick = mac();
                const pair = brick.calls.find((one) => one.meta().name === 'devices.pair');
                const raw = JSON.stringify({
                    key: readFileSync(`${file}.pub`, 'utf8').trim(),
                    name: 'phone',
                });
                return fingerprintOf(await pair?.invoke(context, raw));
            }),
        );

        // Then - each fingerprint is the one ssh-keygen printed, byte for byte
        expect(printed.every((one) => /^SHA256:[A-Za-z0-9+/]{43}$/u.test(one))).toBe(true);
        expect(ported).toStrictEqual(printed);
    });
});
