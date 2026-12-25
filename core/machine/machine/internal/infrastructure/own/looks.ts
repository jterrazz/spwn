import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Machine } from '../../domain/machine.ts';
import type { Host } from './host.ts';
import { listed } from './listing.ts';
import { holding, looking, lookupOf } from './lookup.ts';
import type { Record } from './record.ts';

type Stamps = ReadonlyMap<string, string | undefined>;
type Records = readonly { readonly document: Record; readonly key: string }[];

// value: the last list of a host: the machines, the records it was read with, the stamp of each guest before it, and
// what both say of the machines, with when a list was first read that said so.
type Taken = {
    readonly from: number;
    readonly machines: readonly Machine[];
    readonly marks: string | undefined;
    readonly records: string;
    readonly stamps: Stamps;
};

// value: the one machine of a list that word names, none when none or several are.
function alone({ machines }: Taken, name: string): Machine | undefined {
    const [one, other] = machines.filter((m) => m.id === name || m.name === name);
    return other === undefined ? one : undefined;
}

// value: what the records and the files of the guests say of the machines: each one's name, whether it is made, and the
// identity and the lock of its guest. None when no guest can be told, by a hypervisor that keeps no such file.
function marked(records: Records, stamps: Stamps): string | undefined {
    const marks = records.map(({ document: one, key }) => [
        one.id,
        one.name,
        one.system,
        stamps.get(key),
    ]);
    return marks.some((mark) => mark[3] !== undefined) ? JSON.stringify(marks) : undefined;
}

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
        const from = this.#host.clock().getTime();
        const [before, stamps] = await this.#stamped(context, opened);
        const marks = marked(before, stamps);
        const guests = await opened.guests(context);
        const [records] = await this.#host.book.list(context);
        const machines = listed(guests, records);
        const last = this.#last;
        this.#last = {
            from: last !== undefined && last.marks === marks ? last.from : from,
            machines,
            marks,
            records: JSON.stringify(records),
            stamps,
        };
        return machines;
    }

    // value: what the records and the files of the guests say of the machines now, starting no program.
    readonly marks = async (context: Context): Promise<string | undefined> =>
        marked(...(await this.#stamped(context, await this.#host.open(context))));

    // value: whether those marks say what no list read until then could know: they are not those of the last list, or a
    // later list was the first to say so.
    readonly newer = (marks: string, until: number): boolean => {
        const last = this.#last;
        return last !== undefined && (last.marks !== marks || last.from > until);
    };

    async #stamped(
        context: Context,
        opened: Awaited<ReturnType<Host['open']>>,
    ): Promise<readonly [Records, Stamps]> {
        const [records] = await this.#host.book.list(context);
        const stamps = new Map<string, string | undefined>();
        for (const { key } of records) {
            stamps.set(key, await opened.stamp?.(context, key).catch(() => undefined));
        }
        return [records, stamps];
    }

    // value: the context a command on the machine of that name looks at the machines in.
    async commanding(context: Context, name: string): Promise<Context> {
        const last = this.#last;
        const one = last === undefined ? undefined : alone(last, name);
        return last !== undefined &&
            one?.state === 'running' &&
            (await this.#stands(context, last, one.id))
            ? holding(context, last.machines)
            : looking(context, false);
    }

    // value: the context a call finds the machine of that name in.
    // invariant: a read finds it in the last list while the records and the files of its guest are those that list was
    // read with, so what Spwn keeps of a machine is answered with no program started; an act looks again.
    readonly naming = async (context: Context, name: string): Promise<Context> => {
        const look = lookupOf(context);
        const last = this.#last;
        const one = last === undefined ? undefined : alone(last, name);
        return look !== undefined &&
            look.machines === undefined &&
            last !== undefined &&
            one !== undefined &&
            (await this.#stands(context, last, one.id))
            ? holding(context, last.machines)
            : looking(context);
    };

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
