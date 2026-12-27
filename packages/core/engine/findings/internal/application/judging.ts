import { thisMac } from '../../../../extension/machine.ts';
import type { Fresh } from '../../../../kernel/call/call.ts';
import { asReading } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Last, Word } from '../../../facts/contract/lasting.ts';
import type { Mac, Permission } from './gateway/mac.ts';

// value: what one check found on a machine: what it says, and the repair.
export type Found = { readonly repair: string; readonly says: string };

// value: a check a part of the program gave, read on a machine by its name. `kept` names its word in the table of what
// Spwn last read, says how long it is worth and which acts settle it, which `read` is told as `acts`; a check that costs nothing to read has none, and is read each time.
export type Check = {
    readonly kept?:
        | undefined
        | {
              readonly fresh: Fresh;
              readonly name: string;
              readonly settledBy?: readonly string[] | undefined;
          };
    readonly name: string;
    readonly read: (
        context: Context,
        machine: string,
        acts?: readonly string[],
    ) => Promise<readonly Found[]>;
};

// value: a check as the needs read it: its word on a machine, and when that was read. One that is read each time has no
// date but that of the list.
export type Judged = {
    readonly name: string;
    readonly read: (context: Context, machine: string) => Promise<Word<readonly Found[]>>;
};

// value: what this Mac gives Spwn, as the needs read it.
export type Given = Pick<Mac, 'ask'> & {
    readonly permissions: (context: Context) => Promise<Word<readonly Permission[]>>;
};

// value: what keeps the last word of each check, and what tells a machine from another made under its name.
export type Lasting = {
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly last: Last;
};

// value: whether Spwn starts or stops a machine now.
export type Moving = (machine: string) => boolean;

// value: what a check of a machine that moves ends with. It is a failure so the table of facts never keeps it as a word,
// and no need: nothing was found, and nothing is wrong.
export class UnsettledError extends Error {
    constructor(machine: string) {
        super(`${machine} is being started or stopped`);
        this.name = 'UnsettledError';
    }
}

// value: how old what this Mac gives Spwn may be, in seconds, and what may change it: the owner gives it in System
// Settings, where no act of Spwn says so.
const given: Fresh = { after: ['permissions.*'], most: 240 };

// value: what parts a machine from its creation in a key: a name may hold a space, and never this.
const between = '\n';

// value: what the key of each check read on the machine of that creation ends with.
export function madeAt(creation: string): string {
    return `${between}${creation}`;
}

// invariant: a check is judged from its last word while that is young enough to say, so listing the needs starts no
// program of one that has it, and one read that is slow or fails takes no need away; past it, a check that cannot be
// read says so. A machine made again under a name has no word of the one before. A check is a reading: what it runs on a
// guest is given `readingTime`, and refused at once while its agent is silent.
// invariant: a guest that boots or goes down answers for neither, so no check is asked of it, and what one asked before
// found is dropped. Once it settled, the word that it moved says nothing more, so the check is read for whoever asks.
export function judging(
    check: Check,
    { lasting, moving }: { lasting?: Lasting | undefined; moving?: Moving | undefined },
): Judged {
    const still = (machine: string): void => {
        if (moving?.(machine) === true) {
            throw new UnsettledError(machine);
        }
    };
    const read: Check['read'] = async (context, machine, acts) => {
        still(machine);
        try {
            return await check.read(asReading(context), machine, acts);
        } finally {
            still(machine);
        }
    };
    if (check.kept === undefined || lasting === undefined) {
        return {
            name: check.name,
            read: async (context, machine) => ({
                at: Number.POSITIVE_INFINITY,
                said: await read(context, machine),
            }),
        };
    }
    const last = lasting.last({
        ...check.kept,
        read: async (context, key, acts) =>
            await read(context, key.slice(0, key.indexOf(between)), acts),
    });
    return {
        name: check.name,
        read: async (context, machine) => {
            const creation = await lasting.creation(context, machine);
            const word = await last(context, `${machine}${madeAt(creation)}`);
            return 'failure' in word && word.failure instanceof UnsettledError
                ? { at: Number.POSITIVE_INFINITY, said: await read(context, machine) }
                : word;
        },
    };
}

// invariant: what this Mac gives Spwn is judged from its last word too, and asked for in person.
export function asked(mac: Mac, lasting: Lasting | undefined): Given {
    const last = lasting?.last({
        fresh: given,
        name: 'needs.permissions',
        read: async (context) => await mac.permissions(context),
    });
    return {
        ask: async (context, permission) => await mac.ask(context, permission),
        permissions: async (context) =>
            last === undefined
                ? { at: Number.POSITIVE_INFINITY, said: await mac.permissions(context) }
                : await last(context, thisMac),
    };
}
