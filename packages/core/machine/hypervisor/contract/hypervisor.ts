import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Value } from '../../../kernel/secret/value.ts';
import type { Pulls } from './pulls.ts';
import type { Works } from './work.ts';

// value: where a run of a guest is: behind the Mac, on a network of the Mac's own that reaches nothing else of the
// house, or bridged onto the network the Mac is on, where every device of the house reaches it.
export type Network = 'behind' | 'bridged';

export const behind: Network = 'behind';
export const bridged: Network = 'bridged';

// invariant: an image is named as a guest of the hypervisor may be: small letters, digits, dots and dashes, a letter or
// a digit first, at most 63; a name outside it is no image's, wherever it comes from, so it never reaches the
// hypervisor. The dot is a version's, as the Library's image `ubuntu-24.04` holds one. It is the one grammar of an
// image's name, the image brick's and the machine brick's alike.
const imageName = /^[a-z0-9][a-z0-9.-]{0,62}$/u;

export function anImage(name: string): boolean {
    return imageName.test(name);
}

// value: a guest as its hypervisor says it is now: its name, whether it runs, the size its disk may grow to in
// gigabytes, zero when the hypervisor said none, and the megabytes it takes on this Mac's disk, left out when the
// hypervisor said none.
export type Guest = {
    readonly disk: number;
    readonly name: string;
    readonly running: boolean;
    readonly taken?: number;
};

// value: what a guest is given to run: processors, memory in megabytes and disk in gigabytes; zero leaves each as it
// is.
export type Size = { readonly cpus: number; readonly disk: number; readonly memory: number };

// value: what a guest is given to run as its hypervisor holds it now: its processors and its memory in megabytes, each
// left out when the hypervisor holds none.
export type Sized = { readonly cpus?: number; readonly memory?: number };

// value: what a dial into a guest read of its lockdown, on the run it dialed: `read` is true only when the marker the
// lockdown leaves was read back there, by the key of this Mac. `stays` is a guest whose disk could not take its lockdown:
// it is left behind the Mac, unproved, as it runs.
export type Marker = { readonly read: boolean; readonly stays?: boolean };

// value: the lockdown of a guest, run by the one who holds its key: it is run on the guest at its address, then its
// marker is read back on that same run.
export type Lockdown = {
    readonly lock: (context: Context, guest: string, address: string) => Promise<Marker>;
};

// value: what a command run in a guest printed, and the status it ended with.
export type Ran = {
    readonly bytes?: Uint8Array;
    readonly errors?: string;
    readonly exit: number;
    readonly output: string;
};

// value: the system a guest runs: macOS or Linux.
export type System = 'linux' | 'macos';

export const linux: System = 'linux';

// value: the persistent guest identity and the live objects held only for one image operation.
// The recipient releases them after the last possible rollback.
export type Receipt = {
    uncertain?: boolean;
    dispatched?: 'delete' | 'stop';
    readonly identity: string;
    readonly matches: () => Promise<boolean>;
    readonly release: () => Promise<void>;
};

export type Expected = Receipt | string;

// value: what a create made: a guest, stopped, of this system. Image operations request its identity at creation.
// A failed clone grants no receipt, even if a guest appears under the name.
export type Made = { readonly receipt?: Receipt; readonly system: System };

// value: a folder of the Mac shared into a guest for one run: its absolute path, the tag the guest mounts it by, and
// whether the guest may only read it.
export type Share = { readonly folder: string; readonly readOnly: boolean; readonly tag: string };

// value: a guest an engine stopped as it opened, and why.
export type Stopped = { readonly cause: string; readonly name: string };

// value: how a guest is started: behind the Mac or onto the network, the lockdown its first run behind the Mac runs,
// and the folders of the Mac the run is handed.
export type Start = {
    readonly receipt?: Receipt;
    readonly lockdown: Lockdown | undefined;
    readonly network: Network;
    readonly shares: readonly Share[];
};

// value: what runs the guests of this Mac, for the bricks above it.
//
// invariant: a start behind the Mac with no lockdown boots the guest at once. A start behind the Mac with a lockdown
// boots it there with no share, has the lockdown run and its marker read on that run, and keeps it behind the Mac; one
// handed folders is stopped once read locked down and booted behind the Mac again with them. A start onto the network
// boots it behind the Mac first, has the lockdown run and its marker read on that run, stops it, and only then boots
// it bridged; nothing else lets a guest onto the network, and no guest is booted there with no lockdown to run. Each
// share is a folder of the Mac the
// run is handed under its tag; a share that is no absolute clean path, or holds a word `tart` reads as its own, is
// refused before anything boots.
//
// invariant: a guest is said stopped once its hypervisor says it no longer runs, and never on a stop that failed.
//
// invariant: a create makes a stopped guest from another, its image, under a name no guest holds, and says the system
// it runs as the hypervisor wrote it; a name a guest holds is `taken`, and nothing is made over it. A fetch makes a
// stopped guest from an image of a registry, named by its digest and never by a tag that moves: a source that is not
// `<repository>@sha256:<64 hex>` is `unpinned`, and nothing runs.
//
// invariant: the console of a guest is the last meaningful lines of what it wrote on its serial console in its last
// run, then the last of what its hypervisor said of that run, each at most lines long, zero being all; the escapes of
// a terminal are left out. A guest that never ran here has none.
//
// invariant: a delete removes a stopped guest and its disk, a rename gives a stopped guest another name no guest
// holds, and a resize gives a stopped guest the size it is told; a guest that runs is refused by each, never stopped
// for it. A guest renamed holds no proof, under either name.
//
// invariant: the size of a guest is read from its hypervisor at each asking and kept nowhere; it changes nothing.
//
// invariant: a command that ran in the guest and failed is an answer, with its exit status; a failure is a command that
// could not run there. A command given a time is stopped at it and never answers then: `hypervisor.silent` when the
// guest's agent answers nothing, `hypervisor.cut` when it still does; one given none runs as long as its context.
// The address a guest that runs is reached at is the one on the network when it runs there, else
// behind the Mac, empty when it leased none; it proves nothing of who answers at it. A guest an engine of this Mac
// booted onto the network, this one or an earlier one, is reached only at an address of its own hardware address newer
// than that boot, empty until one is seen, never at one an earlier boot left, and the first one seen is kept while that
// boot runs, across the engine's end, probed directly at an asking where the Mac's table no longer holds it or cannot
// be read. The address a share reaches is the lease list's alone, for a guest that runs, never the wire's.
//
// invariant: the first act of an engine, before it serves: a guest that runs and is asked onto the network is read
// again by its lockdown, and stopped when it is not read locked down; no guest is booted by it.
// value: what a command of a guest is handed beside its words: what it reads on its standard input, and the milliseconds
// it may take.
type Given = {
    readonly input?: undefined | Value;
    readonly within?: number | undefined;
};

export type Hypervisor = {
    // value: only native Tart guests use this Mac’s device identity. A Linux host runs no native Tart guests.
    readonly nativeGuests?: boolean;
    // value: the programs an earlier engine left running for the images; none for a hypervisor that starts none.
    readonly works?: undefined | Works;
    // value: the images kept as they came from a registry; none for a hypervisor that keeps none.
    readonly pulls?: Pulls | undefined;
    readonly space?: (
        context: Context,
    ) => Promise<undefined | { readonly device: string; readonly free: number }>;
    readonly console: (context: Context, name: string, lines: number) => Promise<readonly string[]>;
    readonly create: (
        context: Context,
        name: string,
        from: string,
        purpose?: 'image',
    ) => Promise<Made>;
    readonly delete: (context: Context, name: string, expected?: Expected) => Promise<void>;
    readonly exec: (
        context: Context,
        name: string,
        command: readonly string[],
        given?: Given,
    ) => Promise<Ran>;
    readonly fetch: (
        context: Context,
        name: string,
        source: string,
        purpose?: 'image',
    ) => Promise<Made>;
    readonly identity?:
        | ((context: Context, name: string, issue?: boolean) => Promise<string>)
        | undefined;
    // value: the name a guest gone from its name stands under now, by its kept identity; empty when none, else it fails.
    readonly bearer?:
        | ((context: Context, name: string, kept: string) => Promise<string>)
        | undefined;
    readonly stamp?: (context: Context, name: string) => Promise<string | undefined>;
    // value: the megabytes the disk of a guest takes on this Mac, read from the disk itself; none when it cannot be read.
    readonly takes?: (context: Context, name: string) => Promise<number | undefined>;
    readonly guests: (context: Context) => Promise<readonly Guest[]>;
    readonly leased: (context: Context, name: string) => Promise<string>;
    // value: where a guest runs; the network its record says it boots on, when known, is the one asked first.
    readonly located: (context: Context, name: string, on?: Network) => Promise<string>;
    readonly opened: (
        context: Context,
        onNetwork: readonly string[],
        lockdown: Lockdown | undefined,
    ) => Promise<readonly Stopped[]>;
    readonly rename: (context: Context, from: string, to: string) => Promise<void>;
    readonly resize: (context: Context, name: string, size: Size) => Promise<void>;
    // value: settles the doubt an engine that died in a private boot left on this guest, once seen stopped, if any.
    readonly settle?: (context: Context, name: string) => Promise<void>;
    readonly sized: (context: Context, name: string) => Promise<Sized>;
    readonly start: (context: Context, name: string, asked: Start) => Promise<void>;
    readonly stop: (context: Context, name: string, expected?: Expected) => Promise<void>;
};

export async function identityOf(
    opened: Pick<Hypervisor, 'identity'>,
    context: Context,
    name: string,
    issue = false,
): Promise<string> {
    try {
        return (await opened.identity?.(context, name, issue)) ?? '';
    } catch {
        return '';
    }
}

// value: what the identity of the guest under a name says beside the one kept of the guest Spwn made there.
export type Proof = 'other' | 'same' | 'unproved';

// value: the parts of an identity, by the place each has in it: the mark of the guest, the device and the number of its
// folder, then of its disk, and the instant its disk was made, which an identity of an earlier version lacks.
const parts = { born: 5, disk: 4, folder: 2, mark: 0 } as const;

// invariant: another mark is another guest, for certain. The same mark, folder and disk is the same guest, whatever
// device number a restart gave its volume. An identity that cannot be read proves nothing, nor does the same mark over
// another folder or disk, as a copy has, or over a disk made at another instant: a file system gives a number again.
export function provedBy(kept: string, now: string): Proof {
    if (kept === '' || now === '') {
        return 'unproved';
    }
    const [was, is] = [kept.split('/'), now.split('/')];
    if (was[parts.mark] !== is[parts.mark]) {
        return 'other';
    }
    const told = [parts.folder, parts.disk, ...(was.length > parts.born ? [parts.born] : [])];
    return told.every((at) => was[at] === is[at]) ? 'same' : 'unproved';
}

type Inventory = Pick<Hypervisor, 'guests' | 'identity'>;

async function occupant(opened: Inventory, context: Context, name: string) {
    const all = await opened.guests(context);
    const guests = all.filter((one) => one.name.trim().toLowerCase().normalize('NFC') === name);
    const [guest] = guests;
    return guests.length === 1 && guest?.name === name && typeof guest.running === 'boolean'
        ? guest
        : undefined;
}

export async function current(
    opened: Inventory,
    context: Context,
    name: string,
    expected: string,
): Promise<Guest | undefined> {
    const guest = await occupant(opened, context, name);
    return guest && provedBy(expected, await identityOf(opened, context, name)) === 'same'
        ? guest
        : undefined;
}

export function review(name: string, cause?: unknown): Error {
    const reason = cause instanceof Error ? ` ${cause.message}` : '';
    return new Error(`Check ${name} manually before trying again. Its guest may remain.${reason}`);
}

async function observed(opened: Inventory, context: Context, name: string, receipt: Receipt) {
    const guest = await occupant(opened, context, name);
    const identity = await identityOf(opened, context, name);
    if (!identity) {
        throw new Error('The guest identity could not be read.');
    }
    return guest && identity === receipt.identity && (await receipt.matches()) ? guest : undefined;
}

// invariant: retry only an inconclusive observation. Both reads use a fresh inventory, marker,
// held disk, folder and live root. A mismatch or exhausted retry retires this receipt for rollback too.
// No mutation runs on the detached context here, and caller cancellation still prevents dispatch.
export async function verified(
    opened: Inventory,
    context: Context,
    name: string,
    check: { readonly receipt: Receipt; readonly running?: boolean },
): Promise<Guest> {
    const { receipt, running } = check;
    if (receipt.uncertain === true) {
        throw review(name);
    }
    const asked = { signal: new AbortController().signal, values: context.values };
    const read = async () => await observed(opened, asked, name, receipt);
    const guest = await read()
        .catch(read)
        .catch(() => undefined);
    if (!guest || (running !== undefined && guest.running !== running)) {
        receipt.uncertain = true;
        throw review(name);
    }
    if (context.signal.aborted) {
        throw new Error(`The operation on ${name} was cancelled.`);
    }
    return guest;
}
