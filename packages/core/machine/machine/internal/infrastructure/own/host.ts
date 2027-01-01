import type { Ran as Said } from '../../../../../engine/system/contract/local.ts';
import type { GuestRun, RootPort } from '../../../../../engine/system/contract/root.ts';
import { progressOf } from '../../../../../kernel/call/progress.ts';
import { readingWithin } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { silent } from '../../../../../kernel/failure/mode.ts';
import { open } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { running as active, silent as quiet } from '../../../../hypervisor/contract/modes.ts';
import { noMachine, running } from '../../../contract/modes.ts';
import type { Brings, Reach, Shell } from '../../application/gateway/guest.ts';
import type { Host as Gateway, Sized } from '../../application/gateway/host.ts';
import { Moves } from '../../application/moves.ts';
import type { Machine, Order, Size } from '../../domain/machine.ts';
import { allowed } from './allowed.ts';
import { attended } from './attended.ts';
import { benchesOn } from './benches.ts';
import { firstKey, listened, noteOf, pin, pinBehind, prepared } from './boot.ts';
import { created } from './create.ts';
import { deleted, proofOf, renamed } from './deleting.ts';
import { checked, previewCreate, previewStart } from './draft.ts';
import { stopped } from './ending.ts';
import { creationHeld, forgettable, retain } from './forget.ts';
import type { Forgetting } from './forget.ts';
import { goneOf } from './gone.ts';
import { imaged } from './imaged.ts';
import type { Knows } from './imaged.ts';
import { leftover } from './leftover.ts';
import { enteredBehind, ownKeys, readBack, sealedFor, unaddressed } from './linux.ts';
import { fingerprint, pinnedIn } from './lockdown.ts';
import type { Keys } from './lockdown.ts';
import { behindStart, locatedAt, lockedHere, lockedStart, networkFor } from './locked.ts';
import { marked } from './mark.ts';
import { document, lockedFor, store, verified } from './record.ts';
import type { Record } from './record.ts';
import { is } from './said.ts';
import { shares, still } from './shares.ts';
import { SSHFiles } from './ssh.ts';
import type { Home, SSH } from './ssh.ts';
import { observing, recorded, sampled } from './watch.ts';
import { unseen, Window } from './window.ts';

// value: the port of root in a guest, over the guest's own run, as `packages/core/engine/system` gives it.
export type Root = (name: string, made: boolean, run: GuestRun) => RootPort;

// value: the machines the engine made on this Mac, each known by its record in its memory, run by the hypervisor it is
// handed, opened at the first call that needs it; one that cannot be opened fails every call with its cause.
export class Host {
    open: (context: Context) => Promise<Hypervisor>;
    readonly book: Book<Record>;
    readonly benches: ReturnType<typeof benchesOn>;
    readonly clock: () => Date;
    // value: in milliseconds, zero each one's default: a stopped guest's grace, the pace it is looked at, a boot's wait.
    readonly grace: number;
    readonly look: number;
    readonly boot: number;
    readonly onNetwork: Window;
    root: Root | undefined;
    forget: Forgetting | undefined;
    home: ((context: Context) => Promise<Home>) | undefined;
    unshared: readonly string[] = [];
    // value: whether a machine made from the image of that name is locked down before it reaches the network.
    locks: ((context: Context, image: string) => Promise<boolean>) | undefined;
    // value: whether Spwn fetched or built the image of that name.
    knows: Knows | undefined;
    // value: what follows a machine by its name outside the memory, told each rename, and each machine made, from no name.
    follow: ((context: Context, from: string, to: string) => Promise<void>) | undefined;
    keys: Keys | undefined;
    // value: the dial of a guest's own sshd at an address, answered only by the host key of the print handed.
    reach: Reach | undefined;
    readonly shelf: Shelf;
    ssh: SSH | undefined;
    readonly told = (id: string) => this.onNetwork.told(id);
    readonly changes = observing(this);
    readonly #files = new SSHFiles();
    readonly moves = new Moves();
    shut: ((context: Context, id: string) => Promise<string | undefined>) | undefined;
    readonly watchSignal = this.changes.signal;
    readonly watch = this.changes.watch;
    readonly recorded = async (context: Context) => await recorded(this, context);
    readonly pressure: ((context: Context, disk: number) => Promise<string>) | undefined;

    constructor(given: {
        readonly monotonic?: () => number;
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
        this.benches = benchesOn(this, given.monotonic);
    }

    async retain(context: Context, id: string): Promise<void> {
        await retain(context, this.book, id);
    }

    async pinned(context: Context, name: string): Promise<string> {
        const [kept] = await this.book.get(context, name);
        verified(kept);
        const key = kept?.host_key ?? '';
        return key === '' ? '' : fingerprint(key);
    }

    // invariant: a machine is dialed at the address its hypervisor says it runs at, and only under the print handed:
    // the address proves nothing, the host key that answers does.
    async dial(context: Context, name: string, print: string, brings?: Brings): Promise<Shell> {
        if (this.reach === undefined) {
            throw new Error('this engine dials no machine');
        }
        const [kept] = await this.book.get(context, name);
        verified(kept);
        const shell = await this.reach(context, await this.address(context, name), print, brings);
        return attended(this, { context, name }, shell);
    }

    async address(context: Context, name: string): Promise<string> {
        const opened = await this.open(context);
        const address = await locatedAt(context, this, opened, name);
        if (address === '') {
            throw new Error(this.onNetwork.holds(name) ? unseen : unaddressed);
        }
        return address;
    }

    // value: a machine just started, dialed within the window after a boot onto the network, else while sshd refuses.
    async dialBooted(context: Context, name: string, print: string): Promise<Shell> {
        const dial = async (): Promise<Shell> => await this.dial(context, name, print);
        const listening = async (): Promise<Shell> => await listened(context, this, dial);
        return await this.onNetwork.dial(context, name, dial, listening);
    }

    async leftover(context: Context, id: string) {
        return await leftover(this.shelf, context, id, this.open);
    }

    // invariant: only recorded guests and incomplete makes are visible, in id order.
    async machines(context: Context): Promise<readonly Machine[]> {
        return await sampled(this, context);
    }

    async bootOf(context: Context, name: string) {
        const kept = await checked(context, this, name);
        const locked = await lockedFor(context, name, kept, this.locks);
        return { kept, locked, shared: await shares(context, this, kept.mounts ?? []) };
    }

    // invariant: a pending disk left by an earlier build cannot start or publish a first pin.
    async start(context: Context, name: string): Promise<void> {
        const { kept, locked, shared } = await this.bootOf(context, name);
        const opened = await this.open(context);
        const at = { name, opened };
        this.onNetwork.closed(name);
        context.signal.throwIfAborted();
        progressOf(context).step(`boot ${name}`);
        context.signal.throwIfAborted();
        if (locked) {
            await lockedHere(context, this.book, kept);
            await lockedStart(context, this, at, { kept, shared });
            return;
        }
        const steps = await firstKey(context, this, at, kept);
        await behindStart(context, at, shared);
        await still(context, shared, at);
        progressOf(context).step(`verify host key ${name}`);
        await ownKeys(context, this, at, kept);
        await pinBehind(context, this, at, kept);
        await enteredBehind(context, this, at, { kept, steps });
    }

    async pin(context: Context, guest: string, said: Said): Promise<string> {
        return await pin(context, this, guest, said);
    }

    async stop(context: Context, name: string): Promise<void> {
        this.onNetwork.closed(name);
        const opened = await this.open(context);
        await stopped(context, this, { name, opened });
        await opened.settle?.(context, name);
    }

    async settle(context: Context, name: string): Promise<void> {
        const opened = await this.open(context);
        await opened.settle?.(context, name);
    }

    // invariant: invalid names and networks are refused before opening the hypervisor.
    async create(context: Context, order: Order): Promise<string> {
        await imaged(context, this, order.image);
        await networkFor(context, order, this.locks);
        const opened = await this.open(context);
        await prepared(context, this, opened, order.image);
        return await created(context, this, opened, order);
    }

    readonly noted = async (context: Context, image: string) => await noteOf(context, this, image);

    async resize(context: Context, name: string, size: Size): Promise<void> {
        const opened = await this.open(context);
        await opened.resize(context, name, size).catch((error: unknown) => {
            throw is(error, active) ? running.of(name) : error;
        });
    }

    readonly allowed = allowed.bind(undefined, this);
    readonly previewStart = previewStart.bind(undefined, this);
    readonly previewCreate = previewCreate.bind(undefined, this);
    readonly creation = creationHeld.bind(undefined, this);
    readonly proof = proofOf.bind(undefined, this);
    readonly gone = goneOf.bind(undefined, this);
    readonly delete = deleted.bind(undefined, this);

    async space(context: Context) {
        const opened = await this.open(context);
        return await opened.space?.(context);
    }

    async sized(context: Context, name: string): Promise<Sized> {
        const opened = await this.open(context);
        return await opened.sized(context, name);
    }

    // invariant: a command run as a reading is given the reading's time and no more; a guest whose agent answers
    // nothing is `failure.silent`, never the command's own failure.
    readonly run: Gateway['run'] = async (context, name, command, given = {}) => {
        const opened = await this.open(context);
        return await opened
            .exec(context, name, command, { input: given.input, within: readingWithin(context) })
            .catch((error: unknown) => {
                throw is(error, quiet) ? silent.because(name, error) : error;
            });
    };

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

    readonly readBack = async (context: Context, name: string) => {
        await readBack(context, this, { name, opened: await this.open(context) });
    };

    // invariant: a rename written is done: what could not follow it is refused by the old name at its next use.
    async rename(context: Context, id: string, name: string): Promise<void> {
        const before = await renamed(context, this.book, id, name);
        await this.follow?.(context, before, name).catch(() => undefined);
    }

    readonly made = async (context: Context, name: string) =>
        (await this.creation(context, name)) !== '';

    async spell(context: Context): Promise<void> {
        await this.#files.spelled(context, this.ssh, this.book, this.home);
    }

    async led(context: Context): Promise<void> {
        await this.#files.edited(context, this.ssh, this.home, true);
    }

    async unled(context: Context): Promise<void> {
        await this.#files.edited(context, this.ssh, this.home, false);
    }

    async pinnedKey(context: Context, line: string): Promise<boolean> {
        return await pinnedIn(context, this.book, line);
    }
}
