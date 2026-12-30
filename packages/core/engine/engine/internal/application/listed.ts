import type { Handler, Meta } from '../../../../kernel/call/call.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Device } from '../../../device/composition.ts';
import { compose as composeFacts, standsOn } from '../../../facts/composition.ts';
import type { Changed } from '../../../facts/composition.ts';
import type { Last } from '../../../facts/contract/lasting.ts';
import { madeAt } from '../../../findings/composition.ts';
import type { Findings } from '../../../findings/composition.ts';
import { list as needsList } from '../../../findings/contract/findings.ts';
import type { Memory } from '../../../memory/composition.ts';
import { compose as composeNavigation } from '../../../navigation/composition.ts';
import { compose as composePermissions } from '../../../permissions/composition.ts';
import type { Runner } from '../../../system/contract/local.ts';
import type { Vault } from '../../../vault/composition.ts';
import { readTimeout } from '../../contract/status.ts';
import type { Status } from '../../contract/status.ts';
import { beatsOf } from './beats.ts';
import type { Beats } from './beats.ts';
import type { Names } from './gateway/preferences.ts';
import { holderOf } from './holder.ts';
import { uninstallCalls } from './installed.ts';
import { lifeCalls } from './life.ts';
import { looked } from './looked.ts';
import { own } from './own.ts';
import type { Parts } from './parts.ts';
import { aimed, standing } from './standing.ts';
import { begun, watching } from './watching.ts';
import type { Acting, Told } from './watching.ts';

// value: the bricks the engine composed, whose calls the program lists.
export type Bricks = {
    readonly devices: Device;
    readonly held: Parts;
    readonly needs: Findings;
    readonly notices: { readonly again: () => void; readonly calls: readonly Handler[] };
    readonly remembered: Memory;
    readonly secrets: Vault;
};

// value: what of the engine's world the program's list reads: how it started, whether the machinery gives the machines, the
// names of the owner's preferences, what its life is handed, and what `uninstall` and the permissions are handed.
export type Listing = Parameters<typeof uninstallCalls>[0] & {
    readonly life: Parameters<typeof lifeCalls>[0];
    readonly names: Names | undefined;
    readonly programs?: Runner;
    readonly random?: (count: number) => Uint8Array;
    readonly machined: boolean;
    readonly started: Omit<Status, 'open'>;
};

// value: the calls of the program: the engine's own, its life's, its notices, its uninstall, the permissions of this
// Mac, the parts', the needs', the tree's over the machinery, then the memory's, the devices' and the vault's.
export function listed(world: Listing, bricks: Bricks): readonly Handler[] {
    const { devices, held, needs, notices, remembered, secrets } = bricks;
    return [
        ...own(world.started, world.machined, held.configuration, {
            names: world.names,
            running: world.life.process,
        }),
        ...lifeCalls(world.life, {
            extensions: held.parts.map((part) => part.name),
            jobs: held.jobs,
            machines: {
                ...held.reached,
                closed: devices.closed,
                damaged: remembered.damaged,
                names: held.machines,
            },
        }),
        ...notices.calls,
        ...uninstallCalls(world, secrets.forget, held.unled),
        ...composePermissions(world.programs),
        ...held.calls,
        ...needs.calls,
        ...(held.pages === undefined
            ? []
            : composeNavigation({
                  here: held.here,
                  machines: held.listed,
                  needs: needs.count,
                  pages: held.pages,
                  ...(held.place === undefined ? {} : { place: held.place }),
                  remedy: held.remedy,
                  titled: held.titled,
              })),
        ...remembered.calls,
        ...devices.calls,
        ...secrets.calls,
    ];
}

// value: how long what changed is joined, in milliseconds, before the needs are read again for all of it.
const joined = 100;

// value: says the needs again, once for all that changed since they were last said.
function joining(say: () => void): () => void {
    let waits = false;
    return () => {
        if (!waits) {
            waits = true;
            setTimeout(() => {
                waits = false;
                say();
            }, joined);
        }
    };
}

// invariant: a need is said again once a word it is judged from changed: one of a check, which the first time whoever
// asked for it already has, or the answer of a call the needs or a check name.
function moving(parts: Parts['parts'], again: () => void): (changed: Changed) => void {
    return ({ first, name, own: engines }) => {
        const stands = [
            needsList.fresh,
            ...parts.flatMap((part) => part.checks ?? []).map((one) => one.fresh),
        ];
        const isMoved = engines
            ? !first
            : stands.some((fresh) => fresh !== undefined && standsOn(fresh, name));
        if (isMoved) {
            again();
        }
    };
}

// invariant: an act no check names settles nothing, and one whose machine is gone or cannot be told changes nothing of
// what is read of another.
function settling(
    { creation, parts }: Pick<Parts, 'creation' | 'parts'>,
    settle: (act: string, made: string) => Promise<void>,
): (act: Meta, raw: string) => Promise<void> {
    const named = new Set(
        parts.flatMap((part) => part.checks ?? []).flatMap((one) => one.settledBy ?? []),
    );
    return async (act, raw) => {
        const machine = named.has(act.name) ? aimed(act, raw) : '';
        if (machine === '') {
            return;
        }
        const made = await creation(background(), machine).catch(() => undefined);
        if (made !== undefined) {
            await settle(act.name, madeAt(made));
        }
    };
}

type Beaten = {
    readonly acting: Acting;
    readonly aged: (read: string) => void;
    readonly end: (context: Context) => Promise<void>;
    readonly last: Last;
    readonly program: {
        readonly beats: Beats;
        readonly calls: readonly Handler[];
        readonly logSources: readonly string[];
    };
};

// value: the calls of the program, each act telling that it begins and ends, and the engine's own beat, which the process that holds the engine ticks on its clock.
export function beaten(world: Listing, bricks: Bricks): Beaten {
    const beats = beatsOf(
        bricks.held,
        async () => {
            await facts.again();
        },
        (acts) => begun(told)(acts),
    );
    const again = joining(() => {
        facts.aged(needsList.name);
        bricks.notices.again();
    });
    const facts: ReturnType<typeof composeFacts> = composeFacts({
        calls: listed(world, bricks).map((call) =>
            standing(looked(call, bricks.held.looking), bricks.held),
        ),
        changed: moving(bricks.held.parts, again),
        folders: bricks.held.folders,
        late: (about) => readTimeout.of(about),
        looking: bricks.held.looking,
        now: () => world.life.clock.now().getTime(),
        random: world.random,
        whose: holderOf(bricks.held.creation),
    });
    const { acting, aged, calls, end: readsEnded, last, seen } = facts;
    const settle = settling(bricks.held, facts.settle);
    // invariant: every act has the needs read again once: one whose end the process tells is read again there.
    const told: Told = {
        acting,
        seen,
        settle,
        wake: (saidThere) => {
            bricks.held.wake?.();
            if (!saidThere) {
                bricks.notices.again();
            }
        },
    };
    return {
        acting,
        aged,
        // invariant: the reads under way are ended first, and waited for last, so none holds back what a part lets go.
        end: async (context) => {
            const reads = readsEnded();
            await bricks.held.ends(context);
            await reads;
        },
        last,
        program: {
            beats,
            calls: watching(calls, told),
            logSources: bricks.held.parts.map((part) => part.name),
        },
    };
}
