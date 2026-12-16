import type { Ran as Said } from '../../../../../engine/system/contract/local.ts';
import type { GuestRun, RootPort } from '../../../../../engine/system/contract/root.ts';
import { readingWithin } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { silent } from '../../../../../kernel/failure/mode.ts';
import { open } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import {
    silent as agentSilent,
    running as guestRunning,
} from '../../../../hypervisor/contract/modes.ts';
import { noMachine, running } from '../../../contract/modes.ts';
import type { Shell } from '../../application/gateway/guest.ts';
import type { Ran, Sized } from '../../application/gateway/host.ts';
import { deletable, find, imageNamed } from '../../domain/machine.ts';
import type { Machine, Order, Size } from '../../domain/machine.ts';
import { unheld } from '../../domain/name.ts';
import { keyBehind, listened, pin, pinBehind, sealedFor } from './boot.ts';
import { created, marked, unclaimed } from './create.ts';
import { stopped } from './ending.ts';
import { forgettable } from './forget.ts';
import type { Forgetting } from './forget.ts';
import { fingerprint, lockedFor, pinnedIn } from './lockdown.ts';
import type { Keys, Reach } from './lockdown.ts';
import { lockedStart, networkFor } from './locked.ts';
import { document, notMade, seen, store, systemOf, unread, written } from './record.ts';
import type { Record } from './record.ts';
import { is, watched } from './said.ts';
import { shares, still } from './shares.ts';
import { edited, spelled } from './ssh.ts';
import type { Home, SSH } from './ssh.ts';
import { unseen, Window } from './window.ts';

export type { Keys } from './lockdown.ts';
export type { Home, SSH } from './ssh.ts';

// value: the port of root in a guest, over the guest's own run, as `core/engine/system` gives it.
export type Root = (name: string, made: boolean, run: GuestRun) => RootPort;

// value: the machines the engine made on this Mac, each known by its record in its memory, run by the hypervisor it is
// handed, opened at the first call that needs it; one that cannot be opened fails every call with its cause.
export class Host {
    open: (context: Context) => Promise<Hypervisor>;
    readonly book: Book<Record>;
    readonly clock: () => Date;
    // value: in milliseconds, zero each one's default: a stopped guest's grace, the pace it is looked at, a boot's wait.
    readonly grace: number;
    readonly look: number;
    readonly boot: number;
    // value: the machines booted onto the network at their last start, each waited for within its window.
    readonly onNetwork: Window;
    // value: the port of root in a guest; none sends no poweroff, so every stop is the hard stop.
    root: Root | undefined;
    forget: Forgetting | undefined;
    // value: the owner's home, the only place a machine shares a folder of, and the folders of it no machine shares.
    home: ((context: Context) => Promise<Home>) | undefined;
    unshared: readonly string[] = [];
    // value: whether a machine made from the image of that name is locked down before it reaches the network.
    locks: ((context: Context, image: string) => Promise<boolean>) | undefined;
    // value: this Mac's key, which a lockdown puts in for `admin` and proves; with none, a lockdown refuses.
    keys: Keys | undefined;
    // value: the dial of a guest's own sshd at an address, answered only by the host key of the print handed.
    reach: Reach | undefined;
    // value: the shelf of the records.
    readonly shelf: Shelf;
    // value: the files Spwn keeps for the owner's own ssh; none keeps none.
    ssh: SSH | undefined;
    readonly watch = watched;

    readonly pressure: ((context: Context, disk: number) => Promise<string>) | undefined;

    constructor(given: {
        readonly pressure?: (context: Context, disk: number) => Promise<string>;
        readonly boot?: number;
        readonly clock: () => Date;
        readonly grace?: number;
        readonly look?: number;
        readonly open: (context: Context) => Promise<Hypervisor>;
        readonly reached?: number;
        readonly root?: Root;
        readonly shelf: Shelf;
    }) {
        this.pressure = given.pressure;
        this.open = given.open;
        this.book = open(store, document, given.shelf);
        this.clock = given.clock;
        this.grace = given.grace ?? 0;
        this.look = given.look ?? 0;
        this.boot = given.boot ?? 0;
        this.onNetwork = new Window(given.reached ?? 0);
        this.root = given.root;
        this.shelf = given.shelf;
    }

    // value: the print of the host key the record of the machine of that name pins; empty with no key or no record.
    async pinned(context: Context, name: string): Promise<string> {
        const [kept] = await this.book.get(context, name);
        const key = kept?.host_key ?? '';
        return key === '' ? '' : fingerprint(key);
    }

    // invariant: a machine is dialed at the address its hypervisor says it runs at, and only under the print handed:
    // the address proves nothing, the host key that answers does.
    async dial(context: Context, name: string, print: string): Promise<Shell> {
        if (this.reach === undefined) {
            throw new Error('this engine dials no machine');
        }
        return await this.reach(context, await this.address(context, name), print);
    }

    // value: the address a machine runs at now, as its hypervisor says it.
    async address(context: Context, name: string): Promise<string> {
        const opened = await this.open(context);
        const address = await opened.located(context, name);
        if (address === '') {
            throw new Error(this.onNetwork.holds(name) ? unseen : 'no address of it was found');
        }
        return address;
    }

    // value: a machine just started, dialed within the window after a boot onto the network, else while sshd refuses.
    async dialBooted(context: Context, name: string, print: string): Promise<Shell> {
        const dial = async (): Promise<Shell> => await this.dial(context, name, print);
        const listening = async (): Promise<Shell> => await listened(context, this, dial);
        return await this.onNetwork.dial(context, name, dial, listening);
    }

    // invariant: the fleet is the guests that hold a record, in the order of the ids: a guest of the folder with no
    // record was made by hand and is never listed, and a record whose guest is gone is not listed either, but for one
    // whose system is still unread, whose make wrote it and never its guest, listed not made. A build guest, whose record
    // the build wrote, is one the engine reaches while its image phase runs, and says so (LA-L8 F6).
    async machines(context: Context): Promise<readonly Machine[]> {
        const opened = await this.open(context);
        const guests = await opened.guests(context);
        const [records] = await this.book.list(context);
        const made = new Map<string, Record>(records.map(({ document: kept, key }) => [key, kept]));
        const there = new Set(guests.map((guest) => guest.name));
        const unmade = records
            .map((row) => row.document)
            .filter((kept) => kept.system === unread && !there.has(kept.id))
            .map((kept) => notMade(kept));
        const fleet = guests.flatMap((guest) => {
            const kept = made.get(guest.name);
            return kept === undefined ? [] : [seen(guest, kept)];
        });
        return unmade.length === 0
            ? fleet
            : [...fleet, ...unmade].toSorted((one, other) => (one.id < other.id ? -1 : 1));
    }

    // invariant: only a machine with the record that Spwn made it is started. One whose image declares a lockdown is
    // started as `lockedStart` says; any other machine is started behind the Mac alone, then pinned and keyed. It
    // shares the folders its record names, each read again by the door of the home at this start and once more once it
    // runs.
    async start(context: Context, name: string): Promise<void> {
        const opened = await this.open(context);
        const [kept] = await this.book.get(context, name);
        if (kept === undefined) {
            throw noMachine.of(name);
        }
        const locked = await lockedFor(context, name, kept.image, this.locks);
        const shared = await shares(context, this, kept.mounts ?? []);
        const at = { name, opened };
        this.onNetwork.closed(name);
        if (locked) {
            await lockedStart(context, this, at, { kept, shared });
            return;
        }
        await opened.start(context, name, {
            lockdown: undefined,
            network: 'behind',
            shares: shared.shares,
        });
        await still(context, shared, at);
        await pinBehind(context, this, at);
        await keyBehind(context, this, at, systemOf(kept));
    }

    async pin(context: Context, guest: string, said: Said): Promise<string> {
        return await pin(context, this, guest, said);
    }

    async stop(context: Context, name: string): Promise<void> {
        this.onNetwork.closed(name);
        await stopped(context, this, { name, opened: await this.open(context) });
    }

    // invariant: an image name outside the machines' grammar, or a network its image cannot run on, is refused before
    // the hypervisor is opened, so no word handed to it ever carries one.
    async create(context: Context, order: Order): Promise<string> {
        imageNamed(order.image);
        await networkFor(context, order, this.locks);
        return await created(context, this, await this.open(context), order);
    }

    async resize(context: Context, name: string, size: Size): Promise<void> {
        const opened = await this.open(context);
        await opened.resize(context, name, size).catch((error: unknown) => {
            throw is(error, guestRunning) ? running.of(name) : error;
        });
    }

    async sized(context: Context, name: string): Promise<Sized> {
        const opened = await this.open(context);
        return await opened.sized(context, name);
    }

    // invariant: a running machine is not deleted; a machine deleted loses its record only once its guest is gone, so a
    // delete that fails leaves the machine known as Spwn's. One not made has no guest: its record alone is taken, once
    // its make is stopped. Then all kept about its creation is forgotten (`forgettable`), as for a build guest unmarked.
    async delete(context: Context, name: string): Promise<void> {
        const machine = find(await this.machines(context), name);
        deletable(machine);
        const forget = await forgettable(context, this.book, machine, this.forget);
        if (machine.state === 'not-made') {
            await unclaimed(context, this.book, machine.id);
        } else {
            const opened = await this.open(context);
            await opened.delete(context, name).catch((error: unknown) => {
                throw is(error, guestRunning) ? running.of(name) : error;
            });
            await this.book.delete(context, name);
        }
        await forget();
    }

    // invariant: a command run as a reading is given the reading's time and no more; a guest whose agent answers
    // nothing is `failure.silent`, never the command's own failure.
    async run(context: Context, name: string, command: readonly string[]): Promise<Ran> {
        const opened = await this.open(context);
        const ran = await opened
            .exec(context, name, command, readingWithin(context))
            .catch((error: unknown) => {
                throw is(error, agentSilent) ? silent.because(name, error) : error;
            });
        return ran;
    }

    // invariant: only a machine the engine made has its console read: a guest made by hand is no machine here.
    async console(context: Context, name: string, lines: number): Promise<readonly string[]> {
        if (!(await this.made(context, name))) {
            throw noMachine.of(name);
        }
        const opened = await this.open(context);
        return await opened.console(context, name, lines);
    }

    async mark(context: Context, name: string, image: string): Promise<void> {
        await marked(context, this, await this.open(context), { image, name });
    }

    async unmark(context: Context, name: string): Promise<void> {
        const forget = await forgettable(context, this.book, { id: name }, this.forget);
        await this.book.delete(context, name);
        await forget();
    }

    async seal(context: Context, name: string, system: string): Promise<void> {
        await sealedFor(context, this, { name, opened: await this.open(context) }, system);
    }

    // invariant: a rename writes the new name in the machine's record alone: its id, its guest and every row the memory
    // keeps of it under the id stay as they are. Every other record is judged, its guest made or not.
    async rename(context: Context, id: string, name: string): Promise<void> {
        const [records] = await this.book.list(context);
        unheld(
            records.map((row) => row.document),
            name,
            id,
        );
        await this.book.amend(context, id, (kept, found) => {
            if (!found || kept === undefined) {
                throw noMachine.of(id);
            }
            return written({ ...kept, name });
        });
    }

    async made(context: Context, name: string): Promise<boolean> {
        const [, found] = await this.book.get(context, name);
        return found;
    }

    async spell(context: Context): Promise<void> {
        await spelled(context, this.ssh, this.book, this.home);
    }

    async led(context: Context): Promise<void> {
        await edited(context, this.ssh, this.home, true);
    }

    async unled(context: Context): Promise<void> {
        await edited(context, this.ssh, this.home, false);
    }

    async pinnedKey(context: Context, line: string): Promise<boolean> {
        return await pinnedIn(context, this.book, line);
    }
}
