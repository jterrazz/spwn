import type { Duplex } from 'node:stream';
import type { Dialer, Opened, Opening, Protocol } from 'ssh2';

import { Budget } from './budget.ts';
import { ForbiddenError } from './forbidden.ts';
import { Pace } from './pace.ts';

// value: the smallest packet a far end may ask for, the most channels it may hold at once, and the most bytes that
// wait for it to read: sshd asks for 32 KiB, and is given 2 MiB a channel.
const leastPacket = 4096;
const mostChannels = 64;
const mostUnsent = 64 * 1024 * 1024;

// value: the most room one channel of a far end is believed to have: sshd gives 2 MiB, and a hostile one 4 GiB it never
// reads, which would all wait in this program.
const mostRoom = 4 * 1024 * 1024;

// value: how long one turn of reading should take, in milliseconds, and the fewest and the most bytes it reads.
const turnMs = 10;
const few = 4 * 1024;
const many = 64 * 1024;

// value: what being handed bytes costs beside the reading of them, in milliseconds, so bytes sent one by one are paid for.
const handed = 0.01;

// value: what ssh names a channel that was not opened for want of room, and the one kind of extended data there is.
const shortage = 4;
const stderr = 1;

// value: the share of this program's time the reading of one connection may take, and of all of them together: a
// command may bring a whole file, and a door brings only what is asked.
const burst = 50;
const shares = { command: { all: 3 / 4, one: 1 / 2 }, door: { all: 1 / 4, one: 1 / 10 } };

// value: what a connection is for, known before it is dialed.
export type Brings = keyof typeof shares;

// value: what a connection under guard is given of this program's time beside its reading: `carries` counts it as a
// command until what it answers is called, and `spends` does something for it, and answers what waits until that time is bought.
export type Given = {
    readonly carries: () => () => void;
    readonly spends: (act: () => void) => () => Promise<void>;
};

// value: what is done once a wait is over, in milliseconds.
type Later = (then: () => void, ms: number) => void;

// value: the time reading is paid in: its clock, in milliseconds, what ends a wait, and what the connections read by
// that clock take together.
export type Time = {
    readonly all: Readonly<Record<Brings, Budget>>;
    readonly later: Later;
    readonly now: () => number;
};

// value: a time nothing was taken of yet.
export function time(now: () => number, later: Later): Time {
    const all = {
        command: new Budget(shares.command.all, burst),
        door: new Budget(shares.door.all, burst),
    };
    return { all, later, now };
}

// value: what is known of a connection before its first byte: what it is for, a command when nothing is said, the time it
// is paid in, this program's own when none is given, and the name the time of its far end is kept by, if it has one.
export type Known = {
    readonly brings?: Brings | undefined;
    readonly time?: Time | undefined;
    readonly who?: string | undefined;
};

const real = time(
    () => performance.now(),
    (then, ms) => {
        setTimeout(then, ms);
    },
);

function packet(size: number): void {
    if (size < leastPacket) {
        throw new ForbiddenError(`asked for packets of ${String(size)} bytes`);
    }
}

// invariant: data comes on a channel that stands open, before its end and within its window.
function allowed(channel: Opened | true | undefined, data: Buffer): Opened {
    if (typeof channel !== 'object') {
        throw new ForbiddenError('sent data on a channel that is not open');
    }
    if (channel.incoming.state !== 'open') {
        throw new ForbiddenError('sent data after it said it had ended');
    }
    if (data.length > channel.incoming.window) {
        throw new ForbiddenError('sent more than it was allowed');
    }
    return channel;
}

// value: the opening of a channel with no more room than is believed.
function believed(asked: Opening): Opening {
    return { ...asked, window: Math.min(asked.window, mostRoom) };
}

// invariant: every message is checked before the library acts on it, since the library loops for ever on packets of no
// byte, keeps without bound what is past a window, and ends this program on errors sent after an end. The room a far end
// gives is cut to what is believed of it, so what waits for it to read is bounded, a key exchange it never ends included.
function checked(protocol: Protocol, channels: NonNullable<Dialer['_chanMgr']>): void {
    const { _handlers: own } = protocol;
    const { CHANNEL_DATA, CHANNEL_EXTENDED_DATA, CHANNEL_OPEN, CHANNEL_OPEN_CONFIRMATION } = own;
    const { CHANNEL_WINDOW_ADJUST, GLOBAL_REQUEST } = own;
    own.CHANNEL_OPEN = (on, asked) => {
        packet(asked.packetSize);
        const { _count: standing } = channels;
        if (standing >= mostChannels) {
            on.channelOpenFail(asked.sender, shortage, '');
            return;
        }
        CHANNEL_OPEN(on, believed(asked));
    };
    own.CHANNEL_OPEN_CONFIRMATION = (on, asked) => {
        packet(asked.packetSize);
        CHANNEL_OPEN_CONFIRMATION(on, believed(asked));
    };
    own.CHANNEL_WINDOW_ADJUST = (on, recipient, room) => {
        const channel = channels.get(recipient);
        const left = typeof channel === 'object' ? mostRoom - channel.outgoing.window : 0;
        CHANNEL_WINDOW_ADJUST(on, recipient, Math.min(room, left));
    };
    own.CHANNEL_DATA = (on, recipient, data) => {
        allowed(channels.get(recipient), data);
        CHANNEL_DATA(on, recipient, data);
    };
    own.CHANNEL_EXTENDED_DATA = (on, recipient, data, type) => {
        if (allowed(channels.get(recipient), data).type !== 'session' || type !== stderr) {
            throw new ForbiddenError('sent errors nobody asked for');
        }
        CHANNEL_EXTENDED_DATA(on, recipient, data, type);
    };
    own.GLOBAL_REQUEST = (on, name, answered, data) => {
        if (name !== 'hostkeys-00@openssh.com') {
            GLOBAL_REQUEST(on, name, answered, data);
        } else if (answered) {
            on.requestFailure();
        }
    };
}

// invariant: what came in is read piece by piece, in its order, each paid for before the next and as long as the one
// before says a short turn takes; the connection is left unread while a piece waits, and ends on what one may not hold,
// with why, which whoever holds the connection is told by its stream.
function inTurns(
    stream: Duplex,
    read: (data: Buffer, from: number, to: number) => { cost: number; wait: number },
    later: Later,
): Protocol['parse'] {
    let piece = few;
    const turn = (data: Buffer, from: number, to: number): void => {
        let at = from;
        while (at < to && !stream.destroyed) {
            const end = Math.min(at + piece, to);
            const { cost, wait } = read(data, at, end);
            piece = Math.min(many, Math.max(few, Math.floor((piece * turnMs) / cost)));
            at = end;
            if (wait > 0) {
                stream.pause();
                later(() => {
                    ending(data, end, to);
                }, wait);
                return;
            }
        }
        stream.resume();
    };
    const ending = (data: Buffer, from: number, to: number): void => {
        try {
            turn(data, from, to);
        } catch (error) {
            stream.destroy(error instanceof Error ? error : new Error(String(error)));
        }
    };
    return ending;
}

// invariant: a far end is never trusted to speak ssh as it should, a machine's administrator writing what its sshd
// says: what it may not send ends its connection at that very message, what it does not read is bounded, and what it
// costs to read is a share of the time, its connection left unread meanwhile, that of what it is for from its first
// byte. What is done for it beside its reading is paid out of the same share. A library without the insides this stands on is no connection.
export function guarded(
    client: Pick<Dialer, '_chanMgr' | '_protocol'>,
    stream: Duplex,
    { brings = 'command', time: { all, later, now } = real, who }: Known = {},
): Given {
    const { _chanMgr: channels, _protocol: protocol } = client;
    if (channels === undefined || protocol === undefined) {
        throw new Error('the ssh library is not the one its guard was written for');
    }
    checked(protocol, channels);
    const own = {
        command: new Pace(shares.command.one, burst),
        door: new Pace(shares.door.one, burst),
    };
    const carried = new Set<symbol>();
    const paid = (began: number) => {
        const kind = carried.size > 0 ? 'command' : brings;
        const at = now();
        const cost = at - began + handed;
        return { cost, wait: Math.max(own[kind].spent(at, cost), all[kind].spent(at, cost, who)) };
    };
    const parse = protocol.parse.bind(protocol);
    const read = (data: Buffer, from: number, to: number) => {
        const began = now();
        if (stream.writableLength > mostUnsent) {
            throw new ForbiddenError('read nothing of what it asked for');
        }
        parse(data, from, to);
        return paid(began);
    };
    protocol.parse = inTurns(stream, read, later);
    return {
        carries: () => {
            const one = Symbol('carried');
            carried.add(one);
            return () => {
                carried.delete(one);
            };
        },
        spends: (act) => {
            const began = now();
            act();
            const bought = now() + paid(began).wait;
            return async () => {
                const left = bought - now();
                if (left > 0) {
                    await new Promise<void>((resolve) => {
                        later(resolve, left);
                    });
                }
            };
        },
    };
}
