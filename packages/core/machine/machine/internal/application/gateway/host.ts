import type { Plan } from '../../../../../kernel/call/call.ts';
import type { Left } from '../../../../../kernel/call/stopped.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Detail, Leftover, Ran, Standing } from '../../../contract/documents.ts';
import type { Machine, Order, Size } from '../../domain/machine.ts';
import type { Moves } from '../moves.ts';

export type { Ran } from '../../../contract/documents.ts';

// value: whose the guest of a machine is, and the mark of the doubt when it is not known.
export type Judged = Pick<Detail, 'doubt'> & { readonly proof: Standing };

// value: the processors and the memory in megabytes a machine holds now, each left out when what runs it says none.
export type Sized = { readonly cpus?: number; readonly memory?: number };

export type Untied = 'spent' | 'uncoverable' | 'unread';

// value: what a create from a Machinefile is handed: each key the file declares, its chain resolved with
// no machine in mind, and the follow of that file by the machine just made, by its id, as `machinefile follow` does,
// and the digest of the preview the machine was created with and the word given beside it, each empty for none;
// and, before anything is made, why a create may not be tied to a preview: none shown of that file as it stands, one
// that covers no plan, or a word missing or already used.
export type Machinefiles = {
    readonly resolved: (context: Context, file: string) => Promise<ReadonlyMap<string, string>>;
    readonly follow: (
        context: Context,
        machine: string,
        file: string,
        press?: { readonly preview: string; readonly word: string },
    ) => Promise<void>;
    readonly promised: (
        context: Context,
        file: string,
        press: { readonly preview: string; readonly word: string },
    ) => Promise<undefined | Untied>;
};

// value: a machine whose guest no list holds any more, and whether that guest is known to be gone: a mark of it was kept
// and no folder holds it. With no mark kept, the guest may stand under another name.
export type Gone = { readonly known: boolean; readonly machine: Machine };

// value: a command run on a machine by its name, and what it reads on its standard input, none when it reads nothing.
export type Running = (
    context: Context,
    name: string,
    command: readonly string[],
    input?: Value,
) => Promise<Ran>;

// value: what runs the machines of this host, whatever the technology. Every machine is asked for by its id.
export type Host = {
    // value: the machines Spwn starts or stops now; none is known of a host that keeps none.
    readonly moves?: Moves;
    // value: why the door of a running machine to this engine is shut, none when it is open or there is none.
    readonly shut?: ((context: Context, id: string) => Promise<string | undefined>) | undefined;
    // value: the memory this computer has, in megabytes; none when it does not say.
    readonly memory?: (context: Context) => Promise<number | undefined>;
    // value: the processors this computer has; none when it does not say.
    readonly processors?: (context: Context) => Promise<number | undefined>;
    readonly leftover?: (context: Context, id: string) => Promise<Leftover | undefined>;
    readonly retain?: (context: Context, id: string) => Promise<void>;
    // invariant: the fleet is answered in the order of the ids.
    readonly machines: (context: Context) => Promise<readonly Machine[]>;
    // value: the machines the memory holds, in the same order, when what runs them cannot be asked: each `unread`.
    readonly recorded?: (context: Context) => Promise<readonly Machine[]>;
    // invariant: it throws when whoever asks may not have that machine started, and changes nothing.
    readonly allowed?: (context: Context, id: string) => Promise<void>;
    // invariant: it returns once the machine is running.
    readonly start: (context: Context, id: string) => Promise<void>;
    // value: what the last start of a machine has to tell its owner, said once; none when there is nothing.
    readonly told?: (id: string) => string | undefined;
    // invariant: it returns once the machine is stopped, its disk kept.
    readonly stop: (context: Context, id: string) => Promise<void>;
    // invariant: what an engine that died in the middle of a start left on a machine is settled once the machine is
    // seen stopped; a machine with nothing left on it is left alone.
    readonly settle?: (context: Context, id: string) => Promise<void>;
    // value: what the owner of a machine made from that image should know of it, none when there is nothing.
    readonly noted?: (context: Context, image: string) => Promise<string | undefined>;
    readonly previewCreate?: (
        context: Context,
        order: Order,
    ) => Promise<Plan & { readonly id: string }>;
    readonly previewStart?: (context: Context, name: string) => Promise<Plan>;
    // value: the creation of a machine by its id, as its record says; empty when none does.
    readonly creation?: (context: Context, id: string) => Promise<string>;
    readonly space?: (
        context: Context,
    ) => Promise<undefined | { readonly device: string; readonly free: number }>;
    // invariant: it returns, with the id the machine was made under, once the machine is made from the image under
    // the order's name, stopped, of the size ordered and kept or a throwaway as ordered: under the order's id, or the
    // first of `<id>-2`, `<id>-3`… when what runs the machines holds it. An image that is not there is
    // `machine.no-image`, a disk under the image's `machine.small-disk`. It checks and takes the name inside the claim
    // its context's phases hand it (`phased`, `packages/core/kernel/call`), and fetches nothing holding that claim.
    readonly create: (context: Context, order: Order) => Promise<string>;
    // invariant: a stopped machine is given the size it is told, what is zero left as it is; a running one is refused,
    // `machine.running`, and never stopped for it.
    readonly resize: (context: Context, name: string, size: Size) => Promise<void>;
    // invariant: the processors and the memory a machine holds now, read from what runs it at each asking and kept
    // nowhere; it changes nothing.
    readonly sized: (context: Context, name: string) => Promise<Sized>;
    // invariant: a running machine is refused, `machine.running`, and never stopped for it. A machine not made yet
    // answers the fetch of its image that goes on without it, none when nothing of it does.
    readonly delete: (context: Context, name: string) => Promise<Left | undefined>;
    // value: a finished machine a word names whose guest no list holds any more, which `delete` then forgets; none for
    // any other word. One whose guest has another name now is `machine.renamed-outside`.
    readonly gone?: (context: Context, name: string) => Promise<Gone | undefined>;
    // value: whether the guest of a machine is proved to be the one Spwn made, read without changing it.
    readonly proof?: (context: Context, machine: Machine) => Promise<Judged>;
    // invariant: a machine, running or stopped, takes the new name and keeps its id and everything the host keeps of
    // it under the id; one not there is `machine.no-machine`.
    readonly rename: (context: Context, id: string, name: string) => Promise<void>;
    readonly watchSignal?: () => AbortSignal;
    // invariant: changed is called each time the fleet may have changed, and awaited; the watch ends when the
    // context is done or the host has nothing more to say.
    readonly watch: (
        context: Context,
        changed: () => Promise<boolean>,
        since?: AbortSignal,
    ) => Promise<void>;
    // invariant: a command that ran and failed is an answer, with its exit status; a throw is a command that could not
    // run. It is handed its input on its standard input, or is refused.
    readonly run: (
        context: Context,
        name: string,
        command: readonly string[],
        given?: { readonly input?: undefined | Value; readonly system?: string | undefined },
    ) => Promise<Ran>;
    // invariant: the console of a machine is what its last run wrote on it, then what ran it said of that run, each at
    // most lines long, zero being all; it changes nothing. A machine that never ran has none.
    readonly console: (context: Context, name: string, lines: number) => Promise<readonly string[]>;
};
