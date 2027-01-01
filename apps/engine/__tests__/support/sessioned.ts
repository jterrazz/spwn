import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { calledBy } from '@spwn/core/kernel/call/caller';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import { background, recordedTarget, withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import type { Reached } from '@spwn/core/machine/machine/contract/documents';
import { badName } from '@spwn/core/machine/machine/contract/modes';
import { exec, ssh } from '@spwn/core/machine/machine/contract/reaching';
import { Duplex } from 'node:stream';

import type { Faced } from '../../faced.ts';
import { Sessions } from '../../session.ts';
import { dev, door, wait } from './doored.ts';
import { inner, joined, read } from './specimens.ts';

async function nothing(): Promise<void> {
    await Promise.resolve();
}

export const hostKey = `ssh-ed25519 ${'A'.repeat(68)}`;

// value: port 22 of a machine as a proof holds it: what came to it, what it says, and how much of that was taken.
export class Far {
    readonly came: Uint8Array[] = [];
    readonly stream: Duplex;
    carries = 0;
    ended = false;
    taken = 0;

    constructor(says: readonly Uint8Array[] = []) {
        const waiting = [...says];
        this.stream = new Duplex({
            final: (done) => {
                this.ended = true;
                this.stream.push(null);
                done();
            },
            read: () => {
                const next = waiting.shift();
                if (next !== undefined) {
                    this.taken += 1;
                    this.stream.push(next);
                }
            },
            write: (chunk: Uint8Array, _encoding, done) => {
                this.came.push(new Uint8Array(chunk));
                done();
            },
        });
    }

    // value: a session its door carries, until what it answers is called.
    readonly carried = (): (() => void) => {
        this.carries += 1;
        return () => {
            this.carries -= 1;
        };
    };

    all(): Buffer {
        return Buffer.concat(this.came);
    }
}

// value: the calls that enter a machine, as the core declares them, which answer that address and note each time they ran.
function entering(address: string, ran: string[]): readonly Handler[] {
    const answer =
        (name: string) =>
        async (context: Context): Promise<Reached> => {
            ran.push(`${name} for ${calledBy(context)?.id ?? 'the owner'}`);
            return await Promise.resolve({ address, config: '', hostKey, machine: 'box' });
        };
    return [bind(exec, answer('machines.exec')), bind(ssh, answer('machines.ssh'))];
}

// value: a gate a proof shuts, or holds while it judges, and cuts what it let past.
function gating() {
    const cuts = new Set<() => void>();
    const gate: { judging?: Promise<unknown>; open: boolean } = { open: true };
    const gated: Faced['gated'] = (handler, _tell, refused) => ({
        invoke: async (context, raw, each) => {
            await gate.judging;
            if (!gate.open) {
                const why = inner.of('the gate');
                await refused?.(context, handler.meta(), raw, why);
                throw why;
            }
            const [own, cut] = withCancel(context);
            cuts.add(cut);
            return await handler.invoke(own, raw, each);
        },
        meta: () => handler.meta(),
    });
    const cut = (): void => {
        for (const one of cuts) {
            one();
        }
    };
    return { cut, gate, gated };
}

// value: an agent that signs nothing: what it was told to trust, and who it may sign for, kept for the proof to ask.
function trusted() {
    const signed: ((
        hostKey: string,
        signature: Uint8Array,
        signing?: boolean,
    ) => Promise<boolean>)[] = [];
    const users: unknown[] = [];
    const agent: ConstructorParameters<typeof Sessions>[0]['agent'] = async (
        context,
        connection,
        trusting,
    ) => {
        users.push(trusting?.user);
        signed.push(
            async (key, signature, signing = false) =>
                (await trusting?.pinned(context, key, signature, signing)) ?? false,
        );
        let chunk = await connection.read();
        while (chunk !== undefined) {
            chunk = await connection.read();
        }
    };
    return { agent, signed, users };
}

// value: a door whose gate a proof shuts and whose sessions it cuts, in front of one machine at that address.
export function sessioned(far = new Far(), address = '192.168.64.9') {
    const ran: string[] = [];
    const dialled: string[] = [];
    const kept: string[] = [];
    const { cut, gate, gated } = gating();
    const { agent, signed, users } = trusted();
    const calls = entering(address, ran);
    const sessions = new Sessions({
        agent,
        calls: [...calls, read('start', async () => await Promise.resolve({}))],
        dial: {
            to: async (_context, to) => {
                dialled.push(to);
                return await Promise.resolve(far.stream);
            },
            unnamed: badName,
        },
        gated,
        keep: async (context, name, error) => {
            const target = recordedTarget(context);
            const on = typeof target === 'string' ? target : JSON.stringify(target ?? '');
            const how = error === undefined ? 'done' : from(error).mode.code;
            kept.push(`${calledBy(context)?.id ?? 'the owner'} ${name} ${on} ${how}`);
            await Promise.resolve();
        },
        log: { write: () => undefined },
        now: () => 0,
        // value: a hundred times faster than the engine waits.
        wait: async (ms, cancelled) => {
            await wait(ms / 100, cancelled);
        },
        watching: background(),
    });
    const { answer } = door(
        calls.map((one) => gated(one, () => undefined)),
        {},
        sessions,
    );
    const connects =
        (way: 'agent' | 'engine' | 'pipe') =>
        (caller = dev, drained: () => Promise<void> = nothing): Dialled => {
            const [here, there] = joined();
            answer(background(), { ...here, carries: far.carried, drained }, caller, way);
            return there;
        };
    return {
        agent: connects('agent'),
        cut,
        dialled,
        engine: connects('engine'),
        far,
        gate,
        kept,
        pipe: connects('pipe'),
        ran,
        signed,
        users,
    };
}
