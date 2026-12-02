import type { Files } from '../../engine/system/contract/files.ts';
import { bind, bindWatch } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { leaf } from '../../kernel/configuration/place.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Page, Ran } from './contract/documents.ts';
import {
    cleanup,
    create,
    edit,
    list,
    logs,
    read,
    remove,
    restart,
    start,
    stop,
    watch,
} from './contract/machines.ts';
import { unlock as unlocking, wake as waking } from './contract/macs.ts';
import { unmarked } from './contract/modes.ts';
import type { Host } from './internal/application/gateway/host.ts';
import { Machines } from './internal/application/machines.ts';
import { unlock, wake } from './internal/application/macs.ts';
import type { Macs } from './internal/application/macs.ts';
import { unshared as kept } from './internal/domain/machine.ts';

// value: the paired Macs as the link reaches them, and a paired Mac as it knows it, which `machines unlock` and
// `machines wake` reach: a Mac, not a guest of this one.
export type { Macs } from './internal/application/macs.ts';
export type { Paired } from './internal/domain/mac.ts';

// value: what runs the machines of a host, which whoever composes the fleet hands in.
export type { Host } from './internal/application/gateway/host.ts';

// value: the folders of the owner's home no machine shares, nor one above them: keys, the Mac's own data, and the
// roots that hold this program's tree.
export const unshared: readonly string[] = [...kept];

// value: the fleet as the engine holds it: the calls anyone asks, and what only the engine does for the parts it hosts
// and itself: finding a machine, naming the machines that are there, running a command on one and stopping it.
export type Fleet = {
    readonly calls: readonly Handler[];
    readonly find: (context: Context, name: string) => Promise<void>;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly run: (context: Context, name: string, command: readonly string[]) => Promise<Ran>;
    // value: whether the machine ran and is stopped now, its disk kept; one that does not run is left as it is.
    readonly stop: (context: Context, name: string) => Promise<boolean>;
};

// value: the calls of the machines over a host, each page every part of the program shows on a machine answered with
// a machine's detail.
export function over(host: Host, pages: readonly Page[]): Fleet {
    const machines = new Machines({ host, pages, unshared });
    return {
        calls: [
            bind(list, async (context, input) => await machines.list(context, input)),
            bind(read, async (context, input) => await machines.read(context, input)),
            bind(create, async (context, input) => await machines.create(context, input)),
            bind(start, async (context, input) => await machines.start(context, input)),
            bind(stop, async (context, input) => await machines.halt(context, input)),
            bind(remove, async (context, input) => await machines.delete(context, input)),
            bind(edit, async (context, input) => await machines.edit(context, input)),
            bind(restart, async (context, input) => await machines.restart(context, input)),
            bind(cleanup, async (context, input) => await machines.cleanup(context, input)),
            bindWatch(watch, async (context, input, each) => {
                await machines.watch(context, input, each);
            }),
            bind(logs, async (context, input) => await machines.logs(context, input)),
        ],
        find: async (context, name) => {
            await machines.machine(context, name);
        },
        names: async (context) => {
            const fleet = await machines.list(context, {});
            return fleet.machines.map((one) => one.name);
        },
        run: async (context, name, command) => await machines.run(context, name, command),
        stop: async (context, name) => await machines.stop(context, name),
    };
}

// value: the file the owner makes, in the folder of the program's settings in his home, in the one account whose
// engine may run machines of its own; nothing in the program ever writes it.
export const marker = `.config/${leaf}/own-machines`;

// value: the marker as a refusal names it, from the home.
export const markerSaid = `~/${marker}`;

// value: the most the marker may hold; what it holds is never read.
const markerMost = 1024;

// value: the owner's home as the marker is read in it: the door of its files.
export type Marked = { readonly files: Files };

// invariant: the machines of the engine's own are composed only in a home that holds the marker, a plain file read
// through the door of the home with no link followed: a home that cannot be opened and a marker not there or not read
// each refuse, in a sentence that names what to do, before anything of the hypervisor is composed.
export async function allowed(
    context: Context,
    home: ((context: Context) => Promise<Marked>) | undefined,
): Promise<void> {
    if (home === undefined) {
        throw unmarked.of(markerSaid);
    }
    try {
        const opened = await home(context);
        await opened.files.read(context, marker, markerMost);
    } catch (error) {
        throw unmarked.because(markerSaid, error);
    }
}

// invariant: the engine's own hypervisor, as whoever composes the fleet opens it, is opened only once the home was read
// holding the marker; without it the opening is never asked, so nothing of the hypervisor is composed or placed.
export function behindTheMarker<Opened>(
    home: ((context: Context) => Promise<Marked>) | undefined,
    open: (context: Context) => Promise<Opened>,
): (context: Context) => Promise<Opened> {
    return async (context) => {
        await allowed(context, home);
        return await open(context);
    };
}

// value: the calls that reach a paired Mac, on any fleet: a Mac is the link's, whatever runs the machines.
export function macCalls(macs: Macs): readonly Handler[] {
    return [
        bind(unlocking, async (context, input) => await unlock(macs, context, input)),
        bind(waking, async (context, input) => await wake(macs, context, input)),
    ];
}
