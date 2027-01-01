import { Client } from 'ssh2';
import type { Dialer, Protocol } from 'ssh2';

// value: nothing else done for that long, to the microsecond: a sleep lasts longer than it says.
export function busy(ms: number): void {
    const from = performance.now();
    let spent = 0;
    while (spent < ms) {
        spent = performance.now() - from;
    }
}

// value: how long each wait asked for while `act` runs is, in milliseconds, none of which ever ends.
export function waits(act: () => void): readonly number[] {
    const { setTimeout: real } = globalThis;
    const asked: number[] = [];
    const noted = (_then: () => void, ms: number): void => {
        asked.push(ms);
    };
    Object.assign(globalThis, { setTimeout: noted });
    try {
        act();
    } finally {
        Object.assign(globalThis, { setTimeout: real });
    }
    return asked;
}

// value: how long `act` takes, in milliseconds.
export async function lasted(act: () => Promise<void>): Promise<number> {
    const from = performance.now();
    await act();
    return performance.now() - from;
}

// value: what `act` tells, each read of any connection it dials taking that long from the first byte.
export async function slowly<T>(ms: number, act: () => Promise<T>): Promise<T> {
    const { connect: real } = Client.prototype;
    Client.prototype.connect = function connect(config) {
        real.call(this, config);
        const { _protocol: protocol } = this;
        const parse = protocol?.parse.bind(protocol);
        const late: Protocol['parse'] = (...read) => {
            busy(ms);
            parse?.(...read);
        };
        Object.assign(protocol ?? {}, { parse: late });
        return this;
    };
    try {
        return await act();
    } finally {
        Client.prototype.connect = real;
    }
}

// value: what `act` tells, each link it opens asking for packets of no byte.
export async function hostile<T>(act: () => Promise<T>): Promise<T> {
    const { channel: real } = Client.prototype;
    Client.prototype.channel = function channel(...asked: Parameters<Dialer['channel']>) {
        const { _protocol: protocol } = this;
        const open = protocol?.channelOpen.bind(protocol);
        const empty: Protocol['channelOpen'] = (type, id, room) => {
            open?.(type, id, room, 0);
        };
        Object.assign(protocol ?? {}, { channelOpen: empty });
        return real.apply(this, asked);
    };
    try {
        return await act();
    } finally {
        Client.prototype.channel = real;
    }
}
