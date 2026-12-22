import type { Context } from '../../../../kernel/confirmation/context.ts';
import { linux } from '../../contract/hypervisor.ts';
import type { Guest, Made, Ran, Share, Size, System } from '../../contract/hypervisor.ts';
import type { Boot, Neighbour } from '../../internal/domain/fresh.ts';

// value: one guest of the fake: whether it runs, where, its system and its size.
export type Held = { identity: string; onto: string; running: boolean; size: Size; system: System };

// value: the host key every guest of the fake prints, as a guest's sshd made it at its first boot, unless a proof tells
// `/bin/cat` to answer otherwise.
export const hostKey =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z';

// value: what a running guest answers a command in place of the fake's own answers: its name and the command's words.
export type Inside = (
    name: string,
    command: readonly string[],
    signal: AbortSignal,
) => Promise<Ran>;

export function moved<Value>(held: Map<string, Value>, from: string, to: string): void {
    const kept = held.get(from);
    held.delete(from);
    if (kept !== undefined) {
        held.set(to, kept);
    }
}

export function sized(disk: number): Size {
    return { cpus: 0, disk, memory: 0 };
}

// value: a guest of the fake as a proof hands it: running or not, of the disk given, behind the Mac, on Linux.
export function heldOf(guest: Partial<Guest> & { identity?: string }): Held {
    return {
        identity: guest.identity ?? crypto.randomUUID(),
        onto: '',
        running: guest.running === true,
        size: sized(guest.disk ?? 0),
        system: linux,
    };
}

export function madeOf({ identity, system }: Held, purpose?: 'image'): Made {
    if (purpose !== 'image') {
        return { system };
    }
    let released = false;
    return {
        receipt: {
            identity,
            matches: async () => await Promise.resolve(!released),
            release: async () => {
                released = true;
                await Promise.resolve();
            },
        },
        system,
    };
}

// value: a size given over another, each part that is zero left as it was.
export function resized(was: Size, size: Size): Size {
    return {
        cpus: size.cpus === 0 ? was.cpus : size.cpus,
        disk: size.disk === 0 ? was.disk : size.disk,
        memory: size.memory === 0 ? was.memory : size.memory,
    };
}

// value: the tables of neighbours a proof lays for its guests: each read answers the first table left of the guest,
// the last one kept; a guest laid none answers the lease handed, at the longest time left, or none. A guest named
// unread refuses every read, and each read is said, as `neighbours dev en0`.
export class Neighbourhood {
    readonly #tables = new Map<string, (readonly Neighbour[])[]>();
    readonly #unread = new Set<string>();
    readonly #reads: string[] = [];

    lay(name: string, ...tables: readonly (readonly Neighbour[])[]): this {
        this.#tables.set(name, [...tables]);
        return this;
    }

    // value: the interfaces a proof says are the Mac's Wi-Fi.
    readonly wifi = new Set<string>();

    async wireless(onto: string): Promise<boolean> {
        return await Promise.resolve(this.wifi.has(onto));
    }

    unread(name: string): this {
        this.#unread.add(name);
        return this;
    }

    reads(): readonly string[] {
        return [...this.#reads];
    }

    async read(
        name: string,
        onto: string,
        leased: string | undefined,
    ): Promise<readonly Neighbour[]> {
        this.#reads.push(`neighbours ${name} ${onto}`);
        if (this.#unread.has(name)) {
            throw new Error(`arp -anl -i ${onto}: the table of neighbours could not be read`);
        }
        const tables = this.#tables.get(name);
        if (tables === undefined) {
            return await Promise.resolve(
                leased === undefined || leased === '' ? [] : [{ address: leased, expires: 1200 }],
            );
        }
        return await Promise.resolve((tables.length > 1 ? tables.shift() : tables[0]) ?? []);
    }
}

// value: the boots onto the network the fake is handed to keep, which outlive every hypervisor opened over it, as the
// engine's folder of data does.
export function keeping(): {
    readonly keep: (context: Context, name: string, boot: Boot | undefined) => Promise<void>;
    readonly kept: (context: Context, name: string) => Promise<Boot | undefined>;
} {
    const boots = new Map<string, Boot>();
    return {
        keep: async (_context, name, boot) => {
            if (boot === undefined) {
                boots.delete(name);
            } else {
                boots.set(name, boot);
            }
            await Promise.resolve();
        },
        kept: async (_context, name) => await Promise.resolve(boots.get(name)),
    };
}

// value: the shares of a boot as the fake says them: ` share <folder> <tag>`, then ` ro` when the guest only reads it.
export function shared(shares: readonly Share[]): string {
    return shares
        .map((share) => ` share ${share.folder} ${share.tag}${share.readOnly ? ' ro' : ''}`)
        .join('');
}

// value: the name a guest gone from its name stands under now, by the mark its identity begins with, as the folders of
// Tart tell it.
export function bornBy(guests: ReadonlyMap<string, Held>) {
    return async (_context: Context, name: string, kept: string): Promise<string> => {
        if (guests.has(name)) {
            throw new Error(`The folder of ${name} is still there.`);
        }
        const [mark = ''] = kept.split('/');
        const now = [...guests].find(([, one]) => mark !== '' && one.identity.startsWith(mark));
        return await Promise.resolve(now?.[0] ?? '');
    };
}
