import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { userInfo } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../kernel/confirmation/context.ts';
import type { Trusting } from '../../composition.ts';
import { hostKey } from '../../internal/infrastructure/door/__tests__/support/held.ts';
import { bufferOf, lineOf, marshal, Reader, text } from '../../internal/infrastructure/door/ssh.ts';
import { newMacOf } from '../link/linktest.ts';
import type { Mac } from '../link/linktest.ts';

// value: what a chain of a cell or a contract hands: folders of its own on a real file system.
type Folders = { readonly folder: (name: string) => string };

// value: how a login ended at the real sshd of the forbidden machine, and how many signatures the device key made for it.
export type Relayed = { readonly entered: boolean; readonly signed: number };

const sessionBind = 'session-bind@openssh.com';
const hostbound = 'publickey-hostbound-v00@openssh.com';
const asks = { binding: 27, identities: 11, signature: 13 };
const user = userInfo().username;

// value: what an agent answers to requests written one after the other on one connection.
async function answered(
    mac: Mac,
    trusting: Trusting,
    requests: readonly Uint8Array[],
): Promise<readonly Buffer[]> {
    const waiting = requests.map((one) => text(one));
    const said: Buffer[] = [];
    await mac.link.agent(
        background(),
        {
            read: async () => await Promise.resolve(waiting.shift()),
            write: (bytes) => {
                said.push(Buffer.from(bytes).subarray(4));
            },
        },
        trusting,
    );
    return said;
}

// value: a login, as it is asked of an agent, that names another host key than the one it was made for.
function renamed(asked: Buffer, host: Buffer): Buffer {
    const read = new Reader(asked.subarray(1));
    const [blob = host, data = host] = [read.text(), read.text()];
    const session = new Reader(data).text() ?? host;
    const login = Buffer.concat([
        marshal(session),
        Buffer.from([50]),
        marshal(user, 'ssh-connection', hostbound),
        Buffer.from([1]),
        marshal('ecdsa-sha2-nistp256', blob, host),
    ]);
    return Buffer.concat([Buffer.from([asks.signature]), marshal(blob, login), Buffer.alloc(4)]);
}

type Attack = {
    readonly ask: (asked: Buffer, allowed: Buffer) => Buffer;
    readonly mac: Mac;
    readonly trusting: Trusting;
};

// value: the agent of one who is root in a machine they may enter and in the one that asks: it hands on what the real
// ssh asks, its session bound under the host key of the machine they may enter, which signs whatever its root wants.
function between({ ask, mac, trusting }: Attack, allowed: ReturnType<typeof hostKey>) {
    return (socket: Socket): void => {
        let held = Buffer.alloc(0);
        let session = Buffer.alloc(0);
        const reply = async (request: Buffer): Promise<void> => {
            if (request[0] === asks.binding) {
                const read = new Reader(request.subarray(1));
                read.text();
                read.text();
                session = Buffer.from(read.text() ?? []);
                socket.write(text(Buffer.from([6])));
                return;
            }
            const bound = Buffer.concat([
                Buffer.from([asks.binding]),
                marshal(sessionBind, allowed.blob, session, allowed.sign(session)),
                Buffer.from([0]),
            ]);
            const sent =
                request[0] === asks.signature ? [bound, ask(request, allowed.blob)] : [request];
            const said = await answered(mac, trusting, sent);
            socket.write(text(said.at(-1) ?? Buffer.from([5])));
        };
        socket.on('error', () => undefined);
        socket.on('data', (chunk: unknown) => {
            held = Buffer.concat([held, bufferOf(chunk)]);
            while (held.length >= 4 && held.length >= 4 + held.readUInt32BE(0)) {
                const size = held.readUInt32BE(0);
                void reply(Buffer.from(held.subarray(4, 4 + size)));
                held = held.subarray(4 + size);
            }
        });
    };
}

// value: the real sshd of a machine that trusts the device key, run as the chain's user over the streams of an ssh.
function forbidden(place: string, line: string): { host: string; log: string; way: string } {
    const host = join(place, 'host');
    const made = Bun.spawnSync(
        ['/usr/bin/ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-C', '', '-f', host],
        { env: { HOME: place, PATH: '/usr/bin:/bin' } },
    );
    if (made.exitCode !== 0) {
        throw new Error(`ssh-keygen made no key: ${made.stderr.toString()}`);
    }
    writeFileSync(join(place, 'keys'), `${line}\n`, { mode: 0o600 });
    const log = join(place, 'log');
    const options = [
        `AuthorizedKeysFile=${join(place, 'keys')}`,
        'PidFile=none',
        'StrictModes=no',
        'UsePAM=no',
    ];
    const held = options.map((one) => `-o ${one}`).join(' ');
    return {
        host: readFileSync(`${host}.pub`, 'utf8').trim(),
        log,
        way: `/usr/sbin/sshd -i -f /dev/null -h ${host} -E ${log} ${held}`,
    };
}

// value: how the real ssh, with that agent, ended at the real sshd; `login` is the way ssh signs, plain or as its server
// offers.
async function dialed(
    place: string,
    attack: Attack,
    login: 'unbound' | 'yes',
    direct = false,
): Promise<Relayed> {
    mkdirSync(place);
    const { mac, trusting } = attack;
    const { host, log, way } = forbidden(place, mac.line);
    const own = Buffer.from(host.split(' ')[1] ?? '', 'base64');
    const allowed = hostKey();
    const open = direct
        ? { ...trusting, pinned: only(lineOf(own)) }
        : { ...trusting, pinned: only(allowed.line) };
    const answers = direct ? handed(mac, open) : between({ ...attack, trusting: open }, allowed);
    const server = createServer(answers);
    const agent = join(place, 'agent.sock');
    await new Promise<void>((resolve) => {
        server.listen(agent, resolve);
    });
    const before = mac.key.signed;
    const words = [
        `ProxyCommand=${way}`,
        `IdentityAgent=${agent}`,
        'IdentityFile=none',
        'StrictHostKeyChecking=no',
        'UserKnownHostsFile=/dev/null',
        'BatchMode=yes',
        `PubkeyAuthentication=${login}`,
    ].flatMap((one) => ['-o', one]);
    const ran = Bun.spawn(['/usr/bin/ssh', '-F', 'none', ...words, `${user}@forbidden`, 'true'], {
        env: { HOME: place, PATH: '/usr/bin:/bin' },
        stderr: 'ignore',
        stdin: 'ignore',
        stdout: 'ignore',
    });
    await ran.exited;
    server.close();
    return {
        entered: readFileSync(log, 'utf8').includes('Accepted publickey'),
        signed: mac.key.signed - before,
    };
}

// value: a pin of one host key, and a session that stands whatever opened it, as one at both ends makes it look.
function only(line: string): Trusting['pinned'] {
    return async (_context, asked) => await Promise.resolve(asked === line);
}

// value: the agent of this Mac reached as it is, with nobody between.
function handed(mac: Mac, trusting: Trusting) {
    return (socket: Socket): void => {
        socket.on('error', () => undefined);
        const bytes = socket[Symbol.asyncIterator]();
        void mac.link.agent(
            background(),
            {
                read: async () => {
                    const read: IteratorResult<unknown> = await bytes.next();
                    return read.done === true ? undefined : bufferOf(read.value);
                },
                write: (said) => {
                    socket.write(said);
                },
            },
            trusting,
        );
    };
}

// invariant: who is root in a machine they may enter and in the one that asks writes the session of a third under the
// host key of the first. With a plain login signed, the real sshd of the third lets them in; signed for a machine, a
// plain login gets nothing, and one that names the host key of the first is refused by the third. The login the agent
// is meant for still enters.
export async function relayedToTheRealSshd(
    folders: Folders,
): Promise<Readonly<Record<'meant' | 'named' | 'plain' | 'unguarded', Relayed>>> {
    const place = folders.folder('spwn-relayed');
    const mac = await newMacOf('studio', '0.42.0');
    const pinned = only('');
    const attack: Attack = { ask: (asked) => asked, mac, trusting: { pinned, user } };
    return {
        meant: await dialed(join(place, 'a'), attack, 'yes', true),
        named: await dialed(join(place, 'b'), { ...attack, ask: renamed }, 'yes'),
        plain: await dialed(join(place, 'c'), attack, 'unbound'),
        unguarded: await dialed(join(place, 'd'), { ...attack, trusting: { pinned } }, 'unbound'),
    };
}
