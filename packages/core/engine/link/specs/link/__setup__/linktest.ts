import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';

import type { Handler } from '../../../../../kernel/call/call.ts';
import { greet, of } from '../../../../../kernel/channel/channel.ts';
import type { Build } from '../../../../../kernel/channel/channel.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../device/contract/device.ts';
import type { Key } from '../../../../device/specs/device/__setup__/key.ts';
import { ask as asked, newMac } from '../../../../device/specs/device/__setup__/mac.ts';
import type { Mac as Device } from '../../../../device/specs/device/__setup__/mac.ts';
import { compose } from '../../../composition.ts';
import type { Dialed, Link } from '../../../composition.ts';
import { pair } from '../../../internal/infrastructure/door/__tests__/__setup__/held.ts';
import type { Bytes } from '../../../internal/infrastructure/door/bytes.ts';
import { anything, calls, guards, newRan, noInput } from './specimen.ts';
import type { Option, Ran } from './specimen.ts';
import { Wire } from './transport.adapter.ts';

// value: what the link of a Mac was told: each device, by the book's name and fingerprint, that tried a call answered
// at that Mac alone, in order.
export type Tried = {
    readonly add: (device: Row) => void;
    readonly devices: () => readonly Row[];
};

function newTried(): Tried {
    const devices: Row[] = [];
    return {
        add: (device) => {
            devices.push(device);
        },
        devices: () => [...devices],
    };
}

// value: one Mac of the matrix, composed in this process: its device key, its book on a shelf of its own and the
// calls that keep it, the calls of its build behind its door, and its link.
export type Mac = {
    readonly device: Device;
    readonly devices: readonly Handler[];
    forged: number;
    readonly hello: string;
    readonly key: Key;
    readonly line: string;
    readonly link: Link;
    readonly name: string;
    readonly ran: Ran;
    readonly tried: Tried;
    readonly wires: Map<string, Wire>;
};

function brickOf(handler: Handler): string {
    const { name } = handler.meta();
    return name.slice(0, name.indexOf('.'));
}

// invariant: a build is the program's calls and the channels described from them; the hello carries those marks and
// no other, unless the build is the one whose mark lies.
export async function newMacOf(name: string, version: string, ...options: Option[]): Promise<Mac> {
    const ran = newRan();
    const [answering, described] = calls(ran, options);
    const families = [
        ...new Set(answering.filter((one) => one.meta().far).map((one) => brickOf(one))),
    ];
    const device = newMac(() => families);
    const line = await device.key.public(background());
    const channels = of(
        described.filter((one) => one.meta().far).map((one) => one.meta()),
        guards,
    );
    const build: Build = { commit: '', version };
    const tried = newTried();
    const { brick } = device;
    const swapped = options.find((one) => one.swaps !== undefined)?.swaps;
    const link = compose({
        broke: (error) => {
            for (const one of options) {
                one.broke?.(error);
            }
        },
        build,
        calls: brick.door([...answering, ...brick.calls]),
        channels,
        named: brick.named,
        own: brick.own,
        patience: options.find((one) => one.patience !== undefined)?.patience,
        proves: brick.proves,
        recognize: brick.recognize,
        sign: async (context, message) => {
            const [said, signature] = await brick.sign(context, message);
            return [swapped ?? said, signature];
        },
        tried: async (context, row) => {
            tried.add(row);
            for (const one of options) {
                one.tells?.(context, row);
            }
            await Promise.resolve();
        },
    });
    return {
        device,
        devices: brick.calls,
        forged: 0,
        hello: greet(build, channels).written(),
        key: device.key,
        line,
        link,
        name,
        ran,
        tried,
        wires: new Map(),
    };
}

// value: a call of a brick asked at this Mac, with the owner's word given; what it answered, or the failure it threw.
export async function askHere(
    handlers: readonly Handler[],
    name: string,
    input: unknown,
): Promise<{ readonly error: Error | undefined; readonly out: unknown }> {
    return await asked(handlers, given(background()), name, input);
}

async function must(handlers: readonly Handler[], name: string, input: unknown): Promise<unknown> {
    const { error, out } = await askHere(handlers, name, input);
    if (error !== undefined) {
        throw error;
    }
    return out;
}

// value: the owner pairs the other Mac at this one, under its name, for the channels named, every one when none.
export async function pairOf(mac: Mac, other: Mac, channels = ''): Promise<void> {
    await must(mac.devices, 'devices.pair', { channels, key: other.line, name: other.name });
}

export async function forget(mac: Mac, name: string): Promise<void> {
    await must(mac.devices, 'devices.forget', { device: name });
}

// value: this Mac dials another on a wire of its own, kept under that Mac's name.
export async function dialOf(mac: Mac, other: Mac): Promise<Dialed> {
    const carried = new Wire(mac.line, other);
    mac.wires.set(other.name, carried);
    return await mac.link.dial(background(), other.line, carried);
}

// value: a dials b: a's hello answered by b's door, b greeting a back from its side, each holding the verdict.
export async function join(a: Mac, b: Mac): Promise<readonly [Dialed, Dialed]> {
    const ab = await dialOf(a, b);
    const ba = await dialOf(b, a);
    return [ab, ba];
}

// value: a call asked over the link, its document read as any.
export async function askFar(mac: Mac, dialed: Dialed, name: string): Promise<unknown> {
    if (dialed.peer === undefined) {
        throw new Error('no peer was dialed');
    }
    return await mac.link.ask(background(), dialed.peer, { answers: anything, name }, noInput);
}

// value: what a promise ended with: none when it was kept, its reason when it was not.
export async function outcome(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
        return undefined;
    } catch (error) {
        return error;
    }
}

const cuts: (() => void)[] = [];

// value: every connection `reachOf` opened, cut: a proof calls it once it ends.
export function cutAll(): void {
    for (const cut of cuts.splice(0)) {
        cut();
    }
}

// value: this Mac reaches another by the name its book gave that one, over one connection the other's door answers,
// both ends cut by `cutAll`.
export async function reachOf(mac: Mac, door: Mac, name: string): Promise<Dialed> {
    const [context, cancel] = withCancel(background());
    cuts.push(cancel);
    const [near, far] = await pair();
    void outcome(door.link.answer(context, far));
    return await mac.link.through(context, name, near);
}

// value: one connection on this host's loopback, as its two ends.
export async function connection(): Promise<readonly [near: Socket, far: Socket]> {
    return await pair();
}

// value: one end of a connection as the agent takes it: its bytes as they come, nothing once it ended.
export function bytesOf(socket: Duplex): Bytes {
    const chunks: Uint8Array[] = [];
    const waiting: ((bytes: Uint8Array | undefined) => void)[] = [];
    let ended = false;
    socket.on('data', (chunk: Buffer) => {
        const reader = waiting.shift();
        if (reader === undefined) {
            chunks.push(chunk);
        } else {
            reader(chunk);
        }
    });
    socket.on('close', () => {
        ended = true;
        for (const reader of waiting.splice(0)) {
            reader(undefined);
        }
    });
    return {
        read: async () => {
            const first = chunks.shift();
            if (first !== undefined || ended) {
                return first;
            }
            return await new Promise((resolve) => {
                waiting.push(resolve);
            });
        },
        write: (bytes) => {
            socket.write(bytes);
        },
    };
}
