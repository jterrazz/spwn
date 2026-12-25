import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Machine } from '../../domain/machine.ts';
import type { Host } from './host.ts';
import { listed } from './listing.ts';
import { holding, looking } from './lookup.ts';

// value: the last list of a host: the machines, the records it was read with, and the stamp of each guest before it.
type Taken = {
    readonly machines: readonly Machine[];
    readonly records: string;
    readonly stamps: ReadonlyMap<string, string | undefined>;
};

// invariant: a command runs on a machine only by what the machine is at that moment. The list last taken says it while
// every record is the one it was read with and the guest's stamp, which holds who locks its configuration, is the one
// read before that list; anything else, a guest whose stamp cannot be read too, is listed again.
export class Looks {
    readonly #host: Host;
    #last: Taken | undefined;

    constructor(host: Host) {
        this.#host = host;
    }

    async taken(context: Context): Promise<readonly Machine[]> {
        const opened = await this.#host.open(context);
        const [before] = await this.#host.book.list(context);
        const stamps = new Map<string, string | undefined>();
        for (const { key } of before) {
            stamps.set(key, await opened.stamp?.(context, key).catch(() => undefined));
        }
        const guests = await opened.guests(context);
        const [records] = await this.#host.book.list(context);
        const machines = listed(guests, records);
        this.#last = { machines, records: JSON.stringify(records), stamps };
        return machines;
    }

    // value: the context a command on the machine of that name looks at the machines in.
    async commanding(context: Context, name: string): Promise<Context> {
        const last = this.#last;
        const [one, other] = last?.machines.filter((m) => m.id === name || m.name === name) ?? [];
        const alone = one?.state === 'running' && other === undefined;
        return last !== undefined && alone && (await this.#stands(context, last, one.id))
            ? holding(context, last.machines)
            : looking(context, false);
    }

    async #stands(context: Context, last: Taken, id: string): Promise<boolean> {
        const before = last.stamps.get(id);
        if (before === undefined) {
            return false;
        }
        const opened = await this.#host.open(context);
        const [records] = await this.#host.book.list(context);
        const now = await opened.stamp?.(context, id).catch(() => undefined);
        return now === before && JSON.stringify(records) === last.records;
    }
}
