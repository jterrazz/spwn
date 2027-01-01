import type { Duplex } from 'node:stream';

import type { Handler } from '../../kernel/call/call.ts';
import { challengeSize, greet } from '../../kernel/channel/channel.ts';
import type { Build, Description } from '../../kernel/channel/channel.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Row } from '../device/contract/device.ts';
import { unknown } from '../device/contract/modes.ts';
import type { Transport } from './internal/application/gateway/transport.ts';
import { Link as Joined } from './internal/application/link.ts';
import type {
    Asked,
    Dialed,
    Greeted,
    Own,
    Peer,
    Proves,
    Sign,
} from './internal/application/link.ts';
import { described } from './internal/application/stopping.ts';
import { agent as agentDoor } from './internal/infrastructure/door/agent.ts';
import type { Trusting } from './internal/infrastructure/door/agent.ts';
import type { Bytes } from './internal/infrastructure/door/bytes.ts';
import { dial as dialDoor } from './internal/infrastructure/door/dial.ts';
import { answer as answerDoor } from './internal/infrastructure/door/door.ts';
import type { Door } from './internal/infrastructure/door/door.ts';
import {
    guest as guestDoor,
    reachGuest as reachGuestDoor,
} from './internal/infrastructure/door/guest.ts';
import type { Shell } from './internal/infrastructure/door/guest.ts';
import type { Inward } from './internal/infrastructure/door/inward.ts';
import type { Key } from './internal/infrastructure/door/key.ts';
import { open as openDoor, reach as reachDoor } from './internal/infrastructure/door/network.ts';

// value: the way to one far Mac, as whoever dials it hands it; a far Mac this Mac dialed, and what a dial and a hello
// end with.
export type { Asked, Dialed, Greeted, Peer, Transport, Trusting };

// value: a guest's own sshd this Mac dialed under the host key pinned for it, and what one command run there gave.
export type { Shell };
export type { Inward } from './internal/infrastructure/door/inward.ts';
export type { Ran } from './internal/infrastructure/door/ran.ts';

// value: what the engine hands the brick: the build it runs, the channels of the program, every call of the program
// behind the door of the book, what the book answers the link: a key that says hello, a device by the name this Mac
// gave it, this Mac's public line and its signature of a message, and whether a key signed one; and who is told a
// device tried a call this Mac answers to itself alone: none for a link that tells no one; and who is told what broke
// while the door answered a connection: none for a door that says nothing;
// and how long a call told to stop is waited for, in milliseconds, ten seconds unless said.
export type Given = {
    readonly broke?: (error: Error) => void;
    readonly build: Build;
    readonly calls: readonly Handler[];
    readonly channels: readonly Description[];
    readonly named?: (context: Context, name: string) => Promise<Row>;
    readonly own?: Own;
    readonly patience?: number | undefined;
    readonly proves?: Proves;
    readonly recognize: (context: Context, line: string) => Promise<Row>;
    readonly sign?: Sign;
    readonly tried?: (context: Context, device: Row) => Promise<void>;
};

// value: the words of a command as one line a POSIX shell reads back into the same words, each quoted whole; a word
// holding a NUL, or no word, is refused.
export { quoted } from './internal/infrastructure/door/quoted.ts';

// value: a session carried between two streams and a machine's port 22 at an address, as bytes: what `internal pipe`
// does for the owner's ssh, and the connection to that port alone.
export { carry, sshd } from './internal/infrastructure/door/carry.ts';

// value: the brick as the engine holds it: the door a far Mac knocks at, the challenge it draws, its hello then each of
// its frames, and the dial to a far Mac, its peers and the calls asked of one. `answer` and `through` are the door and
// the dial over one connection, `open` and `reach` the same over the network. `guest` dials a guest's own sshd over one
// connection, as the user named and under the print of the host key pinned for it, and `reachGuest` the same at an
// address of the network. `agent` is the ssh agent the owner's own ssh signs a login to a machine of this Mac through,
// over one connection of bytes, as the engine takes it: it holds this Mac's device key alone and signs a login only to a session bound to a host key
// `pinned` says is the one pinned for a machine of this Mac, its line `ssh-ed25519` then its key, and for a machine that
// asks only a login that names that host key and its one user.
export type Link = {
    readonly agent: (context: Context, connection: Bytes, trusting: Trusting) => Promise<void>;
    readonly answer: (context: Context, stream: Duplex) => Promise<void>;
    readonly ask: <Out>(
        context: Context,
        peer: Peer,
        call: Asked<Out>,
        input: unknown,
    ) => Promise<Out>;
    readonly challenge: (context: Context, line: string) => Promise<Uint8Array>;
    readonly dial: (context: Context, line: string, transport: Transport) => Promise<Dialed>;
    readonly greet: (context: Context, line: string, greeting: Uint8Array) => Promise<Greeted>;
    readonly guest: (
        context: Context,
        stream: Duplex,
        user: string,
        fingerprint: string,
    ) => Promise<Shell>;
    readonly open: (context: Context, address: string) => Promise<void>;
    readonly peers: () => readonly Peer[];
    readonly reach: (context: Context, device: string, address: string) => Promise<Dialed>;
    readonly reachGuest: (
        context: Context,
        address: string,
        user: string,
        fingerprint: string,
    ) => Promise<Shell>;
    readonly serve: (context: Context, line: string, frame: Uint8Array) => Promise<Uint8Array>;
    readonly stop: (context: Context, line: string, frame: Uint8Array) => Promise<Uint8Array>;
    readonly through: (context: Context, device: string, stream: Duplex) => Promise<Dialed>;
};

function failed(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
}

// value: the way a dial reaches a far Mac's door: the connection it opens, and what it does with one it leaves unused.
type Connecting = { readonly connect: () => Promise<Duplex>; readonly unused: () => void };

// invariant: a far Mac is dialed by the name this Mac's book gave it, and a name the book does not hold connects to
// nothing: the key that answers must be the one the book holds for that name, and the link then says hello under that
// key, as the transport proved it.
function dialer(
    given: Given,
    link: Joined,
    key: Key,
): (context: Context, device: string, connecting: Connecting) => Promise<Dialed> {
    return async (context, device, { connect, unused }) => {
        const { named } = given;
        if (named === undefined) {
            unused();
            return { refused: unknown.of(device) };
        }
        let row: Row;
        try {
            row = await named(context, device);
        } catch (error) {
            unused();
            return { refused: failed(error) };
        }
        let way;
        try {
            way = await dialDoor(context, await connect(), key, row.fingerprint);
        } catch (error) {
            return { refused: failed(error) };
        }
        const ended = await link.dial(context, way.line, way);
        if (ended.peer === undefined) {
            way.close();
        }
        return ended;
    };
}

// value: the door of the link as ssh answers it: the device key, the book, and the link's own challenge, hello and
// frames, its hello answered with the door's own and its refusal, either or both.
function doorOf(given: Given, link: Joined, key: Key): Door {
    return {
        broke: given.broke,
        challenge: link.challenge,
        greet: async (context, line, greeting) => {
            const { hello, refused } = await link.greet(context, line, greeting);
            return { body: hello, refused: refused?.message };
        },
        key,
        recognize: given.recognize,
        serve: link.serve,
        stop: link.stop,
    };
}

// value: a guest's sshd as a machine is run through: one command's output as the very bytes it wrote, whole or
// refused past the most; the connections made to a socket of it, each handed as it comes; and its end, with why it was
// ended here when it was.
export type Guest = {
    readonly close: () => Promise<void>;
    readonly gone: Promise<Error | undefined>;
    readonly inward: (
        context: Context,
        path: string,
        take: (connection: Inward) => void,
    ) => Promise<void>;
    readonly run: (
        context: Context,
        words: readonly string[],
        input?: AsyncIterable<Uint8Array> | Uint8Array,
    ) => Promise<{ readonly errors: string; readonly exit: number; readonly output: Uint8Array }>;
};

// invariant: a guest's own sshd is dialed with this Mac's device key and nothing else: no agent, no other key, no book
// of devices, as the user named, at port 22 of its address, and only under the print of the host key pinned for it.
export function guestDial(
    key: Key,
    login: { readonly most: number; readonly user: string },
): (
    context: Context,
    address: string,
    fingerprint: string,
    what?: { readonly brings?: 'command' | 'door' | undefined; readonly machine?: string },
) => Promise<Guest> {
    return async (context, address, fingerprint, { brings, machine } = {}) => {
        const at = address.includes(':') ? `[${address}]:22` : `${address}:22`;
        const reached = await reachGuestDoor(context, at, key, {
            brings,
            fingerprint,
            user: login.user,
            who: machine,
        });
        return {
            close: async () => {
                reached.close();
                await Promise.resolve();
            },
            gone: reached.gone,
            inward: async (...asked) => {
                await reached.inward(...asked);
            },
            run: async (ran, words, input) =>
                await reached.run(ran, words, input ?? new Uint8Array(), login.most),
        };
    };
}

// invariant: the link is composed from the program's own channels and the link's own, which says it can stop a call: its
// hello is theirs and nothing else, so two builds compare what each composed. Its door and its dial ride ssh with this Mac's device key on both ends, and the key a far
// Mac is asked under is the one ssh proved, never a word it sent.
export function compose(given: Given): Link {
    const channels = [...given.channels, described];
    const link = new Joined({
        calls: given.calls,
        descriptions: new Map(channels.map((one) => [one.channel, one])),
        drawChallenge: () => crypto.getRandomValues(new Uint8Array(challengeSize)),
        hello: greet(given.build, channels),
        own: given.own,
        patience: given.patience,
        proves: given.proves,
        recognize: given.recognize,
        sign: given.sign,
        tried: given.tried,
    });
    const key: Key = { own: given.own, sign: given.sign };
    const opened = doorOf(given, link, key);
    const dialed = dialer(given, link, key);
    return {
        agent: async (context, connection, trusting) => {
            await agentDoor(context, connection, key, trusting);
        },
        answer: async (context, stream) => {
            await answerDoor(opened, context, stream);
        },
        ask: link.ask,
        challenge: link.challenge,
        dial: link.dial,
        greet: link.greet,
        guest: async (context, stream, user, fingerprint) =>
            await guestDoor(context, stream, key, { fingerprint, user }),
        open: async (context, address) => {
            await openDoor(opened, context, address);
        },
        peers: link.peers,
        reach: async (context, device, address) =>
            await dialed(context, device, {
                connect: async () => await reachDoor(context, address),
                unused: () => undefined,
            }),
        reachGuest: async (context, address, user, fingerprint) =>
            await reachGuestDoor(context, address, key, { fingerprint, user }),
        serve: link.serve,
        stop: link.stop,
        through: async (context, device, stream) =>
            await dialed(context, device, {
                connect: async () => await Promise.resolve(stream),
                unused: () => {
                    stream.destroy();
                },
            }),
    };
}

export { overSSH } from './internal/infrastructure/door/owner.ts';
