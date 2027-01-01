import { join } from 'node:path';
import type { Duplex } from 'node:stream';

import { Anchor } from '../../../engine/device/__tests__/device/anchor.adapter.ts';
import { Key } from '../../../engine/device/__tests__/device/key.ts';
import { ask } from '../../../engine/device/__tests__/device/mac.ts';
import { Presence } from '../../../engine/device/__tests__/device/presence.ts';
import { channels, compose } from '../../../engine/engine/composition.ts';
import type { Core } from '../../../engine/engine/composition.ts';
import { connection } from '../../../engine/link/__tests__/link/linktest.ts';
import { anything } from '../../../engine/link/__tests__/link/specimen.ts';
import type { Link } from '../../../engine/link/composition.ts';
import { createSystem, realKernel } from '../../../engine/system/composition.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { given } from '../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { ending, scratch } from './machines.ts';
import type { Fleet } from './machines.ts';

const system = createSystem(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
);

const build = { commit: '', version: '0.42.0' };

// value: a call asked of the composed core by a paired Mac, over the link: what it answered, or the sentence of its
// refusal with the whole chain.
export type Far = (name: string, input: unknown) => Promise<string>;

async function pair(calls: readonly Handler[], key: string, name: string): Promise<void> {
    const { error } = await ask(calls, given(background()), 'devices.pair', {
        channels: '',
        key,
        name,
    });
    if (error !== undefined) {
        throw error;
    }
}

// value: a second engine of the proof, the engine alone with the doors of a Mac and a memory in a home of its own:
// the Mac that asks.
async function mini(): Promise<{ readonly core: Core; readonly key: Key }> {
    const key = new Key();
    const core = compose({
        clock: { now: () => new Date('2026-11-30T00:00:00Z') },
        devices: { anchor: new Anchor(), key, presence: new Presence() },
        started: { pid: 0, since: '', socket: '' },
    });
    const home = scratch('mini');
    const state = join(home, 'state');
    const opened = await system.opened(state, home);
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    const held = await opened.local.held(state);
    if (typeof held === 'string') {
        throw new TypeError(held);
    }
    const closed = await core.remember(held, opened.local.uid);
    ending(closed);
    return { core, key };
}

async function answering(link: Link, context: Context, far: Duplex): Promise<void> {
    try {
        await link.answer(context, far);
    } catch {
        await Promise.resolve();
    }
}

// value: the calls of the core with those of the families named said far, so both links put their channels on: the one
// way a Mac that asks sends a call of a family that holds no far call, and the Mac that answers judges it alone.
function sending(calls: readonly Handler[], families: RegExp | undefined): readonly Handler[] {
    if (families === undefined) {
        return calls;
    }
    return calls.map((handler) =>
        families.test(handler.meta().name)
            ? { ...handler, meta: () => ({ ...handler.meta(), far: true }) }
            : handler,
    );
}

// invariant: a far call of these proofs is asked as a paired Mac asks it and no other way: a second engine, paired
// both ways on the owner's word for every channel, dials the composed core over one connection of this host's loopback,
// which the core's own link answers: the transport's proof of the key, the door of the book of devices, then the call
// under the context that door made. Nothing here builds that context. The link is answered with no word of the owner,
// as the shipped engine answers it, unless the proof gives one to the loop that answers: no link carries a word, so
// that is the one way a proof reaches what stands behind a confirmation. The families a proof names have their channels
// put on at both ends, so the Mac that answers is the one that refuses their calls. The Mac that asks describes the same
// calls, or those `older` makes of them, as one on an earlier build.
export async function pairedMac(
    on: Fleet,
    worded: (context: Context) => Context = (context) => context,
    families?: RegExp,
    older: (calls: readonly Handler[]) => readonly Handler[] = (calls) => calls,
): Promise<Far> {
    const far = await mini();
    await pair(on.calls, await far.key.public(background()), 'mini');
    await pair(far.core.calls, await on.key.public(background()), 'studio');
    const described = sending(on.calls, families);
    const answers = on.core.link(build, channels(described), on.calls);
    const asks = far.core.link(build, channels(older(described)), far.core.calls);
    const [context, cancel] = withCancel(background());
    ending(cancel);
    const [near, end] = await connection();
    void answering(answers, worded(context), end);
    const dialed = await asks.through(context, 'studio', near);
    const { peer } = dialed;
    if (peer === undefined) {
        throw new Error(`the paired Mac was refused: ${String(dialed.refused)}`);
    }
    return async (name, input) => {
        try {
            return JSON.stringify(
                await asks.ask(background(), peer, { answers: anything, name }, input),
            );
        } catch (error) {
            return error instanceof Error ? error.message : String(error);
        }
    };
}
