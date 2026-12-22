import { generateKeyPairSync, sign } from 'node:crypto';

import { of } from '../../../../../kernel/channel/channel.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import { channels, compose, guards, over } from '../../../composition.ts';
import type { Reach } from '../../../composition.ts';

const started = { pid: 0, since: '', socket: '' };

const sessionBind = 'session-bind@openssh.com';

// value: bytes as the ssh wire writes a string: their length on four bytes, then them.
function text(bytes: Uint8Array): Buffer {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([length, bytes]);
}

// value: one request of the agent's wire, its parts written whole behind their length.
function framed(...parts: readonly Uint8Array[]): Uint8Array {
    return Uint8Array.from(text(Buffer.concat(parts)));
}

// value: OpenSSH's binding of a connection to a session: an ed25519 host key, the session, the host key's signature
// over it, and that it is not forwarded.
function binding(): Buffer {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const point = Buffer.from(publicKey.export({ format: 'jwk' }).x ?? '', 'base64url');
    const session = Buffer.from('the session of this login');
    const type = text(Buffer.from('ssh-ed25519'));
    const host = Buffer.concat([type, text(point)]);
    const signature = Buffer.concat([type, text(sign(null, session, privateKey))]);
    return Buffer.concat([text(host), text(session), text(signature), Buffer.from([0])]);
}

// value: the engine composed with no world, its link joined on its own calls and their channels.
function joined(): ReturnType<typeof compose> {
    const core = compose({ started });
    core.link({ commit: 'c', version: 'v' }, channels(core.calls), core.calls);
    return core;
}

// value: the words a reach was refused in, none when it answered.
async function refusal(reach: () => Promise<unknown>): Promise<string> {
    try {
        await reach();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: how many channels the calls describe; a wire that names one document twice throws.
function described(crossing: Parameters<typeof of>[0]): number {
    return of(crossing, guards).length;
}

describe('composed', () => {
    test('the engine declares its own status and the calls of each brick it composes, and no other', () => {
        // Given - the calls of the engine's own bricks, composed over no space
        const names = compose({ started }).calls.map((handler) => handler.meta().name);

        // Then - the status, the judge, the notices, the preferences, the switches, the memory, the devices, the vault, the needs, the permissions
        expect(names.toSorted()).toStrictEqual([
            'devices.forget',
            'devices.key',
            'devices.link',
            'devices.list',
            'devices.pair',
            'devices.reach',
            'devices.show',
            'engine.beat',
            'engine.doctor',
            'engine.judge',
            'engine.logs',
            'engine.notices',
            'engine.quit',
            'engine.restart',
            'engine.status',
            'engine.uninstall',
            'extensions.list',
            'extensions.off',
            'extensions.on',
            'extensions.show',
            'extensions.state',
            'extensions.unset',
            'memory.dump',
            'memory.reset',
            'needs.clear',
            'needs.fix',
            'needs.list',
            'needs.show',
            'permissions.ask',
            'permissions.list',
            'permissions.tell',
            'preferences.show',
            'vault.add',
            'vault.grant',
            'vault.list',
            'vault.remove',
            'vault.revoke',
        ]);
    });

    test('every document the composed program declares holds a name of its own, whichever brick declares it', () => {
        // Given - every call of the engine, as if each crossed a link
        const crossing = compose({ started }).calls.map((handler) => ({
            ...handler.meta(),
            far: true,
        }));

        // Then - no two bricks declare a document of one name: the program composes
        expect(described(crossing)).toBeGreaterThan(0);
    });

    test('the engine serves the agent of the link over a connection it is handed, and answers what the agent does not know as its failure', async () => {
        // Given - the engine composed and its link joined, its agent handed one connection that asks one request of an unknown type, then ends
        const core = joined();
        const asked = [Uint8Array.of(0, 0, 0, 1, 99)];
        const written: number[] = [];
        await core.agent(background(), {
            read: async () => await Promise.resolve(asked.shift()),
            write: (bytes) => {
                written.push(...bytes);
            },
        });

        // Then - the agent's failure, one byte long, and the agent ended with the connection
        expect(written).toStrictEqual([0, 0, 0, 1, 5]);
    });

    test('the agent the engine serves pins no host key while no machine is known, so it refuses every binding', async () => {
        // Given - a host key that signs a session, and the binding OpenSSH asks the agent to keep for it, not forwarded
        const core = joined();
        const asked = [framed(Buffer.from([27]), text(Buffer.from(sessionBind)), binding())];
        const written: number[] = [];

        // When - the engine's agent is handed one connection that asks that binding, then ends
        await core.agent(background(), {
            read: async () => await Promise.resolve(asked.shift()),
            write: (bytes) => {
                written.push(...bytes);
            },
        });

        // Then - the binding is refused: no host key is pinned for a machine of this Mac
        expect(written).toStrictEqual([0, 0, 0, 1, 28]);
    });

    test('the link the engine composes is joined on the program it is handed, and holds no peer before it dials one', () => {
        // Given - the engine composed, then its link joined on its own calls and their channels
        const core = compose({ started });
        const linked = core.link({ commit: 'c', version: 'v' }, channels(core.calls), core.calls);

        // Then - no Mac is reached yet
        expect(linked.peers()).toStrictEqual([]);
    });

    test('the link is joined once: a second join is refused, and the first stays the one link of this Mac', () => {
        // Given - the engine composed, then its link joined on its own calls
        const core = joined();

        // When - it is joined again
        let said = '';
        try {
            core.link({ commit: 'd', version: 'w' }, channels(core.calls), core.calls);
        } catch (error) {
            said = error instanceof Error ? error.message : String(error);
        }

        // Then - refused
        expect(said).toBe('the link of this Mac is joined once');
    });

    test('the agent answers nothing before the link is joined: it is served by the one link alone', async () => {
        // Given - the engine composed, its link not joined
        const core = compose({ started });
        const asked = [Uint8Array.of(0, 0, 0, 1, 99)];
        const written: number[] = [];

        // When - its agent is handed one connection that asks one request
        await core.agent(background(), {
            read: async () => await Promise.resolve(asked.shift()),
            write: (bytes) => {
                written.push(...bytes);
            },
        });

        // Then - nothing was written, and the request was never read
        expect([written, asked.length]).toStrictEqual([[], 1]);
    });

    test('the agent asks the machines whether a host key is pinned, and keeps a binding to one they pin', async () => {
        // Given - the engine over a space whose machines pin every host key they are asked of, its link joined
        const pinned: string[] = [];
        const core = over(
            { started },
            {
                fleet: () => ({
                    pinned: async (_context, hostKey) => {
                        pinned.push(hostKey.split(' ')[0] ?? '');
                        return await Promise.resolve(true);
                    },
                }),
            },
        );
        core.link({ commit: 'c', version: 'v' }, channels(core.calls), core.calls);
        const asked = [framed(Buffer.from([27]), text(Buffer.from(sessionBind)), binding())];
        const written: number[] = [];

        // When - its agent is handed one connection that asks that binding, then ends
        await core.agent(background(), {
            read: async () => await Promise.resolve(asked.shift()),
            write: (bytes) => {
                written.push(...bytes);
            },
        });

        // Then - the machines were asked of the host key by its line, and the binding was kept
        expect([pinned, written]).toStrictEqual([['ssh-ed25519'], [0, 0, 0, 1, 6]]);
    });

    test('the machines are handed the delivery of the vault, which refuses a caller of the link and a machine not of this Mac', async () => {
        // Given - the engine over a space that keeps what its machines are composed on, and names no machine
        let reach: Reach | undefined;
        over(
            { started },
            {
                fleet: (given) => {
                    reach = given;
                    return {};
                },
            },
        );

        // When - a secret is delivered to dev, asked through the link, then by this Mac's own engine
        const said = [
            await refusal(
                async () =>
                    await reach?.deliver(
                        presenting(background(), 'ssh-ed25519 AAAA'),
                        'dev',
                        'token',
                    ),
            ),
            await refusal(async () => await reach?.deliver(background(), 'dev', 'token')),
        ];

        // Then - the vault refused each in its own words, before any book or keychain was read
        expect(said.map((one) => one.split(':')[0])).toStrictEqual([
            'vault.far',
            'vault.unknown-machine',
        ]);
    });

    test('the channels of security are the four the link guards', () => {
        // Given - the guards the engine hands the description of its channels
        const handed = [...guards];

        // Then - the four of security, sorted
        expect(handed).toStrictEqual(['device', 'grants', 'permissions', 'vault']);
    });
});
