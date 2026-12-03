import type { Held, System } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { lock as lockName, socket as socketName } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { join } from 'node:path';

import { foreign, held, unplaced } from './modes.ts';

// value: what a recall hands its reader: the folder of the program's state, held by its descriptor, and the user the
// process runs as; none when there is no folder or no lock to read under.
export type Recalling = { readonly folder: Held; readonly uid: number };

// value: the read of the memory with no engine: the calls it answers, and what closes what it opened.
export type Read = (
    context: Context,
    place: Recalling | undefined,
) => Promise<readonly [calls: readonly Handler[], closed: () => Promise<void>]>;

// value: what a recall answers: the calls its reader answered, and what lets go of all it held once they are done.
export type Recalled = readonly [calls: readonly Handler[], done: () => Promise<void>];

async function nothing(context: Context, read: Read): Promise<Recalled> {
    const [calls, closed] = await read(context, undefined);
    return [calls, closed];
}

// invariant: with no engine, a reader holds the engine's folder as the engine does: a folder or a lock that is not
// there reads as nothing, nothing is made, and the reader is handed none. Where the folder stands, the system is opened
// as every start opens it, before the lock is asked, beside a live engine too: in the folder `door` of the state, made
// at 0700 when it is not there, a door left over a minute is taken away, and one door is written, loaded and unlinked,
// so the folder `door` is all the recall adds, left empty. It takes the engine's lock shared
// before it reads, so no engine opens the memory meanwhile, and a lock an engine holds refuses it as it refuses a second
// engine, before anything is read. The reader is handed the folder by its descriptor; the process is never moved into
// it and its mask is never changed (plan amendment 24), so what the reader makes it makes through the folder held, at
// 0600. Once done, the lock is let go and the folder closed, a read that throws included.
export async function recall(
    context: Context,
    where: { readonly home: string; readonly state: string; readonly system: System },
    read: Read,
): Promise<Recalled> {
    const { home, state, system } = where;
    if (state === '') {
        throw unplaced.of('');
    }
    const opened = await system.standing(state, home);
    if (opened === undefined) {
        return await nothing(context, read);
    }
    if ('refused' in opened) {
        throw foreign.of(`${state}: ${opened.refused}`);
    }
    const folder = await opened.local.held(state);
    if (typeof folder === 'string') {
        throw foreign.of(`${state}: ${folder}`);
    }
    const lock = await folder.shared(lockName);
    if (!('release' in lock)) {
        await folder.close();
        if ('absent' in lock) {
            return await nothing(context, read);
        }
        const socket = join(state, socketName);
        throw 'busy' in lock
            ? held.of(lock.holder === '' ? socket : `${socket}: pid ${lock.holder}`)
            : foreign.of(`${state}: ${lock.refused}`);
    }
    const done = async (): Promise<void> => {
        await lock.release();
        await folder.close();
    };
    try {
        const [calls, closed] = await read(context, { folder, uid: opened.local.uid });
        return [
            calls,
            async () => {
                try {
                    await closed();
                } finally {
                    await done();
                }
            },
        ];
    } catch (error) {
        await done();
        throw error;
    }
}
