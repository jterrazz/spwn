import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Device } from '../../../device/composition.ts';
import { compose as composeFacts } from '../../../facts/composition.ts';
import type { Findings } from '../../../findings/composition.ts';
import type { Memory } from '../../../memory/composition.ts';
import { compose as composeNavigation } from '../../../navigation/composition.ts';
import { compose as composePermissions } from '../../../permissions/composition.ts';
import type { Runner } from '../../../system/contract/local.ts';
import type { Vault } from '../../../vault/composition.ts';
import { readTimeout } from '../../contract/status.ts';
import type { Status } from '../../contract/status.ts';
import { beatsOf } from './beats.ts';
import type { Beats } from './beats.ts';
import { kept } from './counted.ts';
import type { Names } from './gateway/preferences.ts';
import { uninstallCalls } from './installed.ts';
import { lifeCalls } from './life.ts';
import { looked } from './looked.ts';
import { own } from './own.ts';
import type { Parts } from './parts.ts';
import { standing } from './standing.ts';
import { watching } from './watching.ts';
import type { Acting } from './watching.ts';

// value: the bricks the engine composed, whose calls the program lists.
export type Bricks = {
    readonly devices: Device;
    readonly held: Parts;
    readonly needs: Findings;
    readonly notices: { readonly again: () => void; readonly calls: readonly Handler[] };
    readonly remembered: Memory;
    readonly secrets: Vault;
};

// value: what of the engine's world the program's list reads: how it started, whether a space gives the machines, the
// names of the owner's preferences, what its life is handed, and what `uninstall` and the permissions are handed.
export type Listing = Parameters<typeof uninstallCalls>[0] & {
    readonly life: Parameters<typeof lifeCalls>[0];
    readonly names: Names | undefined;
    readonly programs?: Runner;
    readonly random?: (count: number) => Uint8Array;
    readonly spaced: boolean;
    readonly started: Omit<Status, 'open'>;
};

// value: the calls of the program: the engine's own, its life's, its notices, its uninstall, the permissions of this
// Mac, the parts', the needs', the tree's over a space, then the memory's, the devices' and the vault's.
export function listed(world: Listing, bricks: Bricks): readonly Handler[] {
    const { devices, held, needs, notices, remembered, secrets } = bricks;
    return [
        ...own(world.started, world.spaced, held.configuration, world.names),
        ...lifeCalls(world.life, {
            extensions: held.parts.map((part) => part.name),
            jobs: held.jobs,
            machines: { ...held.reached, damaged: remembered.damaged, names: held.machines },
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
                  needs: kept(needs.count, () => world.life.clock.now()),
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

// value: the calls of the program, each read of a page telling the engine's own beat which machine a window watches,
// and that beat, which the process that holds the engine ticks on its clock.
export function beaten(
    world: Listing,
    bricks: Bricks,
): {
    readonly acting: Acting;
    readonly end: (context: Context) => Promise<void>;
    readonly program: {
        readonly beats: Beats;
        readonly calls: readonly Handler[];
        readonly logSources: readonly string[];
    };
} {
    const beats = beatsOf(bricks.held);
    const {
        acting,
        calls,
        end: readsEnded,
    } = composeFacts({
        calls: listed(world, bricks).map((call) =>
            standing(looked(call, bricks.held.looking), bricks.held),
        ),
        folders: bricks.held.folders,
        late: (about) => readTimeout.of(about),
        now: () => world.life.clock.now().getTime(),
        random: world.random,
    });
    const program = {
        beats,
        // invariant: every act has the needs read again once: one whose end the process tells is read again there.
        calls: watching(calls, beats, {
            acting,
            wake: (told) => {
                bricks.held.wake?.();
                if (!told) {
                    bricks.notices.again();
                }
            },
        }),
        logSources: bricks.held.parts.map((part) => part.name),
    };
    return {
        acting,
        // invariant: the reads under way are ended first, and waited for last, so none holds back what a part lets go.
        end: async (context) => {
            const reads = readsEnded();
            await bricks.held.ends(context);
            await reads;
        },
        program,
    };
}
