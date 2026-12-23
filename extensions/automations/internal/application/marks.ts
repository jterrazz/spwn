import { marked } from '@spwn/core/extension';
import type { Machine } from '@spwn/core/extension';

// value: the file of a job as it was last read, how many it had before, and since when it is that one.
type Read = { readonly at: string; readonly before: number; readonly held: Uint8Array };

export function same(one: Uint8Array, other: Uint8Array): boolean {
    return one.length === other.length && one.every((byte, at) => byte === other[at]);
}

// invariant: the file of a job may hold a secret, so its mark says which file was read, and since when, and nothing of
// what it holds, not even its sum, from which a short secret is guessed. It ends with the engine: a question left open
// across a restart is asked again.
export class Marks {
    readonly #read = new Map<string, Read>();

    of(machine: Machine, label: string, held: Uint8Array): string {
        const job = JSON.stringify([machine.name(), label]);
        const last = this.#read.get(job);
        const now =
            last !== undefined && same(last.held, held)
                ? last
                : { at: machine.now(), before: (last?.before ?? -1) + 1, held };
        this.#read.set(job, now);
        return marked([job, String(now.before), now.at]);
    }
}

// value: the mark of a job that could not be read when it was asked about, which no job that is read has.
export function unreadOf(machine: Machine, label: string): string {
    return marked(['unread', machine.name(), label]);
}
