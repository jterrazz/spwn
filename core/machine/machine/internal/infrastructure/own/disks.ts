import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { current, identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { hostFailed, noImage } from '../../../contract/modes.ts';
import { folded } from '../../domain/name.ts';
import type { Host } from './host.ts';
import { written } from './record.ts';
import type { Record } from './record.ts';
import { withoutCancel, words } from './said.ts';

type Disk = { name: string; readonly guest: string; uncertain?: string };
type Role = 'original' | 'replacement';

function changed(name: string): Error {
    return hostFailed.of(`${name}: cannot verify the disk identity`);
}

async function absent(context: Context, opened: Hypervisor, name: string) {
    const guests = await opened.guests(context);
    return !guests.some((one) => folded(one.name) === name);
}

async function location(context: Context, opened: Hypervisor, disk: Disk) {
    if (disk.uncertain !== undefined) {
        return disk.uncertain;
    }
    if (disk.guest && (await identityOf(opened, context, disk.name)) === disk.guest) {
        return disk.name;
    }
    return `uncertain (${disk.name})`;
}

// invariant: the claim and both moves carry the same two identities. Only the successful creation
// of a new guest can issue one. No subsequent observation of a name can enroll a disk.
export class Disks {
    readonly #host: Host;
    readonly opened: Hypervisor;
    readonly #source: Disk;
    readonly #old: Record;
    readonly original: Disk;
    #replacement: Disk;
    #operation = '';
    #attempted = false;
    #denied = false;

    constructor(host: Host, opened: Hypervisor, old: Record, source: Disk & { fresh: string }) {
        this.#host = host;
        this.opened = opened;
        this.#old = old;
        this.#source = source;
        this.original = { name: old.id, guest: old.guest ?? '' };
        this.#replacement = { name: source.fresh, guest: '' };
    }

    get replacement() {
        return this.#replacement;
    }

    get attempted() {
        return this.#attempted;
    }

    async #record(context: Context, disk: Disk, name = disk.name) {
        const [record] = await this.#host.book.get(context, name);
        if (!disk.guest.trim() || !record || record.id !== name || record.guest !== disk.guest) {
            throw changed(name);
        }
        if (disk === this.original) {
            if (record.made !== this.#old.made || record.host_key !== this.#old.host_key) {
                throw changed(name);
            }
        } else if ((record.operation ?? '') !== this.#operation || record.ephemeral === true) {
            throw changed(name);
        }
        return record;
    }

    async prove(context: Context, role: Role, running?: boolean) {
        const disk = this[role];
        if (this.#denied) {
            throw changed(disk.name);
        }
        this.#denied = true;
        const record = await this.#record(context, disk);
        const guest = await current(this.opened, context, disk.name, disk.guest);
        if (
            !guest ||
            (running !== undefined && guest.running !== running) ||
            context.signal.aborted
        ) {
            throw changed(disk.name);
        }
        this.#denied = false;
        return record;
    }

    async #image(context: Context) {
        const { name, guest } = this.#source;
        if (this.#denied) {
            throw changed(name);
        }
        this.#denied = true;
        if (
            !guest ||
            guest === this.original.guest ||
            (await this.#host.made(context, name)) ||
            (await this.#host.holds?.(context, name)) !== guest
        ) {
            throw noImage.of(name);
        }
        this.#denied = false;
    }

    async clone(context: Context, name: string, from: string, token: string) {
        this.#operation = token;
        const [claim] = await this.#host.book.get(context, name);
        if (
            from !== this.#source.name ||
            name !== this.replacement.name ||
            claim?.operation !== this.#operation ||
            !(await absent(context, this.opened, name))
        ) {
            throw changed(name);
        }
        await this.prove(context, 'original');
        await this.#image(context);
        context.signal.throwIfAborted();
        this.#attempted = true;
        const made = await this.opened.create(context, name, from);
        const guest = await identityOf(this.opened, context, name, true);
        if (!guest.trim() || guest === this.original.guest || guest === this.#source.guest) {
            throw changed(name);
        }
        this.#replacement = { name, guest };
        await this.#host.book.amend(context, name, (record) => {
            if (record?.operation !== this.#operation || record.id !== name) {
                throw changed(name);
            }
            return written({ ...record, guest });
        });
        await this.#image(context);
        return made;
    }

    async undo(context: Context, name: string, made: boolean) {
        if (!this.#attempted) {
            return;
        }
        if (name !== this.replacement.name) {
            throw changed(name);
        }
        if (!made) {
            if (!(await absent(context, this.opened, name))) {
                throw changed(name);
            }
            return;
        }
        await this.prove(context, 'original');
        await this.#image(context);
        await this.prove(context, 'replacement', false);
        await this.opened.delete(context, name, this.replacement.guest);
        if (!(await absent(context, this.opened, name))) {
            throw changed(name);
        }
        this.#attempted = false;
    }

    async pair(context: Context, role: Role, running?: boolean) {
        await this.#image(context);
        const other = role === 'original' ? 'replacement' : 'original';
        const second = await this.prove(context, other, false);
        const first = await this.prove(context, role, running);
        if (first.ephemeral === true || second.ephemeral === true) {
            throw changed(this.original.name);
        }
        return first;
    }

    async move(context: Context, role: Role, to: string) {
        const disk = this[role];
        const from = disk.name;
        const target = await this.#record(context, disk, to);
        if (target.ephemeral === true || !(await absent(context, this.opened, to))) {
            throw changed(to);
        }
        await this.pair(context, role, false);
        try {
            await this.opened.rename(context, from, to);
            disk.name = to;
            await this.prove(context, role, false);
        } catch (error) {
            const read = withoutCancel(context);
            const found = [];
            for (const name of [from, to]) {
                if (await current(this.opened, read, name, disk.guest).catch(() => undefined)) {
                    found.push(name);
                }
            }
            if (found.length === 1 && found[0] !== undefined) {
                disk.name = found[0];
            } else {
                disk.uncertain = `uncertain (${from} or ${to})`;
            }
            throw error;
        }
    }

    async remove(context: Context, running: boolean, key: string) {
        this.#operation = '';
        await this.#image(context);
        const { name, guest } = this.original;
        const next = await this.prove(context, 'replacement', running);
        if (
            next.host_key !== key ||
            !key ||
            next.ephemeral === true ||
            next.completed === undefined
        ) {
            throw changed(next.id);
        }
        const old = await this.prove(context, 'original', false);
        if (old.ephemeral === true) {
            throw changed(name);
        }
        await this.#delete(context, name, guest);
    }

    async #delete(context: Context, name: string, guest: string) {
        let failure: unknown;
        try {
            await this.opened.delete(context, name, guest);
        } catch (error) {
            failure = error;
        }
        const read = withoutCancel(context);
        const gone = await this.#removed(read, name, guest).catch(() => undefined);
        if (gone !== true) {
            if (gone === undefined) {
                this.original.uncertain = `uncertain (${name} or removed)`;
            }
            throw failure instanceof Error ? failure : changed(name);
        }
        if (failure !== undefined) {
            this.#host.forget?.warn?.('Original disk removed', `${name}: ${words(failure)}`);
        }
    }

    async #removed(context: Context, name: string, guest: string) {
        const guests = await this.opened.guests(context);
        if (guests.some((one) => folded(one.name) === name)) {
            return false;
        }
        for (const entry of guests) {
            if ((await identityOf(this.opened, context, entry.name)) === guest) {
                this.original.name = entry.name;
                return false;
            }
        }
        return true;
    }

    async locations(context: Context) {
        const read = withoutCancel(context);
        const first = await location(read, this.opened, this.original);
        const second = await location(read, this.opened, this.replacement);
        return `${this.#old.name}: original ${first}, replacement ${second}`;
    }
}
