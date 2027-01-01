import type { Key } from '../../extension/key.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Mode } from '../../kernel/failure/mode.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { identityOf } from '../hypervisor/contract/hypervisor.ts';
import { sameDisk } from '../hypervisor/contract/same.ts';
import type { scopes } from './contract/scope.ts';
import type { Fleet } from './internal/application/gateway.ts';
import { keysOf } from './internal/application/keys.ts';
import { Standing } from './internal/application/standing.ts';
import { wordOf } from './internal/domain/level.ts';
import { Granting } from './internal/infrastructure/rows/rows.ts';

// value: the store of what each machine was given, which the engine declares to the memory.
export { store } from './internal/infrastructure/rows/rows.ts';

// value: what the brick is handed: the shelf of the memory, the machine of a name, the clock, and what opens the
// machines of this Mac, which the fleet sets once it is made.
type Given = Pick<Fleet, 'find' | 'now'> & {
    readonly absent: Mode;
    readonly builds: { open?: (context: Context) => Promise<Parameters<typeof identityOf>[0]> };
    readonly shelf: Shelf;
};

// value: the two keys of a Machinefile, and what stands for a machine now, which the gate of the engine judges the
// calls of a machine by: the creation that made it, empty for its owner's, its creation, its id, its name, its scope,
// whether that scope is in doubt, and its protection, none when no record names it. `changed` says when a row was
// written or withdrawn, until what it answers is called; `forget` says it of a machine just forgotten.
type Scoping = {
    readonly absent: Mode;
    readonly changed: (told: () => void) => () => void;
    readonly forget: () => Promise<void>;
    readonly keys: readonly Key[];
    readonly now: (
        context: Context,
        machine: string,
    ) => Promise<
        | undefined
        | {
              readonly by: string;
              readonly creation: string;
              readonly doubted: boolean;
              readonly guarded: boolean;
              readonly id: string;
              readonly name: string;
              readonly scope: (typeof scopes)[number];
          }
    >;
};

// invariant: the brick reads its two keys of a Machinefile, plans, keeps and withdraws them, and says what stands; what
// a call needs is the engine's to judge. With no fleet to read a disk by, no disk is told, and no scope stands.
export function compose({ absent, builds, find, now, shelf }: Given): Scoping {
    const fleet: Fleet = {
        disk: async (context, id) => {
            const guests = await builds.open?.(context);
            return guests === undefined ? '' : await identityOf(guests, context, id);
        },
        find,
        now,
        same: sameDisk,
    };
    const standing = new Standing(new Granting(shelf), fleet);
    return {
        absent,
        changed: (told) => standing.changed(told),
        forget: async () => {
            standing.tell();
            await Promise.resolve();
        },
        keys: keysOf(standing),
        now: async (context, machine) => {
            const { damaged, guarded, kept, level, made } = await standing.now(
                context,
                machine,
                false,
            );
            return made === undefined
                ? undefined
                : {
                      by: made.by,
                      creation: made.creation,
                      doubted: damaged || kept !== level,
                      guarded,
                      id: made.id,
                      name: made.name,
                      scope: wordOf(level),
                  };
        },
    };
}
