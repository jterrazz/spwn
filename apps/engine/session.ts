import type { Pinned } from '@spwn/core/engine/link';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import { encoder } from '@spwn/core/kernel/command/lines';
import type { Connection } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import type { Duplex } from 'node:stream';

import { guest } from './address.ts';
import { logging, watched } from './answering.ts';
import type { Bound } from './bounded.ts';
import { carried } from './carried.ts';
import type { Inward } from './carried.ts';
import { journaled, keptBy } from './ended.ts';
import { faced } from './faced.ts';
import type { Faced } from './faced.ts';
import { given } from './held.ts';
import { unreached } from './modes.ts';

// value: what a session of a machine goes through: the ssh agent of this Mac, which asks at each signature whether the
// host key of a session may be signed for, and the connection to the port 22 of a machine.
export type Ways = {
    readonly agent?:
        | ((context: Context, connection: Connection, pinned?: Pinned) => Promise<void>)
        | undefined;
    readonly dial?: ((context: Context, address: string) => Promise<Duplex>) | undefined;
};

type Given = Faced &
    Ways & {
        readonly calls: readonly Handler[];
        readonly wait: Bound['wait'];
        // value: a context that ends with the engine.
        readonly watching: Context;
    };

// value: a session that runs: who opened it, how it was asked, the host key pinned for the machine it goes to, and the
// first bytes that machine sent.
type Opened = {
    readonly creation: string;
    readonly hostKey: string;
    readonly meta: Meta;
    readonly raw: string;
    seen: Buffer;
};

// value: the most bytes of a first line, how long it is waited for, how many of the first bytes a machine sent are kept,
// which hold the signature of its host key, and the bytes and the time an agent is served for. In milliseconds.
const most = { agent: 64 * 1024, line: 256, login: 60_000, seen: 16 * 1024, silent: 10_000 };

const opening = encoder.encode(`${toldLine({ kind: 'none' })}\n`);
const newline = 0x0a;

// value: the calls a first line opens a session under, each with the input it is judged by; the words of a command are
// the machine's own, and never reach the engine here.
const asks: Readonly<Record<string, (machine: string) => unknown>> = {
    'machines.exec': (machine) => ({ command: ['true'], machine }),
    'machines.ssh': (machine) => ({ machine }),
};

// value: the first line of a connection and the bytes that came after it, none when it ends, is too long or too late.
async function firstLine(
    connection: Inward,
    wait: Bound['wait'],
): Promise<undefined | { readonly line: string; readonly rest: Uint8Array }> {
    const spoke = new AbortController();
    const late = async (): Promise<void> => {
        await wait(most.silent, spoke.signal);
        if (!spoke.signal.aborted) {
            connection.close();
        }
    };
    const lapse = late();
    try {
        let held = Buffer.alloc(0);
        for (
            let chunk = await connection.read();
            chunk !== undefined;
            chunk = await connection.read()
        ) {
            held = Buffer.concat([held, chunk]);
            const end = held.indexOf(newline);
            if (end !== -1 && end <= most.line) {
                return { line: held.subarray(0, end).toString(), rest: held.subarray(end + 1) };
            }
            if (held.length > most.line) {
                return undefined;
            }
        }
        return undefined;
    } finally {
        spoke.abort();
        await lapse;
    }
}

function fieldOf(answer: unknown, name: string): string {
    const held: unknown =
        typeof answer === 'object' && answer !== null ? Reflect.get(answer, name) : undefined;
    return typeof held === 'string' ? held : '';
}

// invariant: a session of a machine goes where the gate let it alone: the machine it names is judged before its address
// is read or anything is dialled, and the session is a call that lasts, cut as soon as what let it is over. It is one
// line of the journal as it opens, under the call it was asked by, and never holds the words of its command.
export class Sessions {
    readonly #given: Given;
    readonly #open = new Set<Opened>();

    constructor(asked: Given) {
        this.#given = asked;
    }

    // invariant: the machine that asks reads one line before the first byte of the session: an empty one, or why it was
    // refused.
    async pipe(
        context: Context,
        connection: Inward,
        counted: (handler: Handler) => Handler,
    ): Promise<void> {
        const first = await firstLine(connection, this.#given.wait);
        const [name = '', machine = '', ...more] = first?.line.split(' ') ?? [];
        const input = Object.hasOwn(asks, name) ? asks[name] : undefined;
        const call = this.#given.calls.find((one) => one.meta().name === name);
        if (first === undefined || input === undefined || call === undefined || more.length > 0) {
            return;
        }
        const raw = JSON.stringify(input(machine));
        const meta = { ...call.meta(), follows: true };
        const passing = {
            invoke: async (own: Context) => {
                await this.#passed(own, { call, connection, meta, raw, rest: first.rest });
            },
            meta: () => meta,
        };
        const { watching } = this.#given;
        const lasting = logging(watched(passing, watching), this.#given);
        try {
            await counted(faced(lasting, this.#given)).invoke(context, raw);
        } catch (error) {
            const refused = toldLine({ failure: from(error), kind: 'failure' });
            connection.write(encoder.encode(`${refused}\n`));
        }
    }

    // invariant: the agent signs for a machine only the login of a session it has open now, in the bytes of which the
    // host key pinned for the other machine signed, and that the gate lets go on at that moment.
    async agent(context: Context, connection: Inward): Promise<void> {
        const [own, stop] = withCancel(context);
        const late = async (): Promise<void> => {
            await this.#given.wait(most.login, own.signal);
            stop();
            connection.close();
        };
        const lapse = late();
        let left = most.agent;
        const read = async (): Promise<Uint8Array | undefined> => {
            const chunk = await connection.read();
            left -= chunk?.length ?? 0;
            return left < 0 ? undefined : chunk;
        };
        try {
            await this.#given.agent?.(
                own,
                { read, write: connection.write },
                async (asking, hostKey, signature) =>
                    await this.#stands(asking, hostKey, signature),
            );
        } finally {
            stop();
            await lapse;
        }
    }

    async #stands(context: Context, hostKey: string, signature: Uint8Array): Promise<boolean> {
        const creation = calledBy(context)?.creation;
        const found = [...this.#open].find(
            (one) =>
                one.creation === creation &&
                one.hostKey === hostKey &&
                signature.length > 0 &&
                one.seen.includes(signature),
        );
        if (found === undefined) {
            return false;
        }
        const { meta, raw } = found;
        const judged = faced(
            { invoke: async () => await Promise.resolve({}), meta: () => meta },
            { ...this.#given, keep: undefined },
        );
        await judged.invoke(context, raw);
        return this.#open.has(found);
    }

    async #passed(
        context: Context,
        asked: {
            readonly call: Handler;
            readonly connection: Inward;
            readonly meta: Meta;
            readonly raw: string;
            readonly rest: Uint8Array;
        },
    ): Promise<void> {
        const { call, connection, meta, raw, rest } = asked;
        const reached: { hostKey: string; socket?: Duplex } = { hostKey: '' };
        const dialling: Handler = {
            invoke: async (own) => {
                const answer = await call.invoke(own, raw);
                reached.hostKey = fieldOf(answer, 'hostKey');
                reached.socket = await this.#dialled(own, raw, fieldOf(answer, 'address'));
            },
            meta: call.meta,
        };
        const kept = keptBy(this.#given, meta);
        await (kept === undefined ? dialling : journaled(dialling, kept)).invoke(context, raw);
        const { hostKey, socket } = reached;
        if (socket === undefined) {
            return;
        }
        const creation = calledBy(context)?.creation ?? '';
        const opened: Opened = { creation, hostKey, meta, raw, seen: Buffer.alloc(0) };
        this.#open.add(opened);
        try {
            if (!context.signal.aborted) {
                connection.write(opening);
            }
            await carried(context, connection, socket, {
                heard: (bytes) => {
                    if (opened.seen.length < most.seen) {
                        opened.seen = Buffer.concat([opened.seen, bytes]).subarray(0, most.seen);
                    }
                },
                rest,
                wait: this.#given.wait,
            });
        } finally {
            this.#open.delete(opened);
        }
    }

    async #dialled(context: Context, raw: string, address: string): Promise<Duplex> {
        const { dial } = this.#given;
        if (dial === undefined || !guest(address)) {
            throw unreached.of(
                `${fieldOf(given(raw), 'machine')} at ${JSON.stringify(address)}: not the address of a guest`,
            );
        }
        const socket = await dial(context, address);
        return socket.on('error', () => undefined);
    }
}
