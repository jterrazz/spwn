import { thisMac } from '../../../../extension/machine.ts';
import type { Fresh } from '../../../../kernel/call/call.ts';
import { asReading } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Last } from '../../../facts/contract/lasting.ts';
import type { Mac } from './gateway/mac.ts';

// value: what one check found on a machine: what it says, and the repair.
export type Found = { readonly repair: string; readonly says: string };

// value: a check a part of the program gave, read on a machine by its name. `kept` names its word in the table of what
// Spwn last read, and says how long it is worth; a check that costs nothing to read has none, and is read each time.
export type Check = {
    readonly kept?: undefined | { readonly fresh: Fresh; readonly name: string };
    readonly name: string;
    readonly read: (context: Context, machine: string) => Promise<readonly Found[]>;
};

// value: what keeps the last word of each check, and what tells a machine from another made under its name.
export type Lasting = {
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly last: Last;
};

// value: how old what this Mac gives Spwn may be, in seconds, and what may change it: the owner gives it in System
// Settings, where no act of Spwn says so.
const given: Fresh = { after: ['permissions.*'], most: 240 };

// value: what parts a machine from its creation in a key: a name may hold a space, and never this.
const between = '\n';

// invariant: a check is judged from its last word, so listing the needs starts no program of one that has a word, and a
// check stale, failed or being read keeps the need it had. A machine made again under a name has no word of the one
// before. A check is a reading: what it runs on a guest is given `readingTime`, and refused at once while its agent is
// silent.
export function judging(check: Check, lasting: Lasting | undefined): Check {
    const read: Check['read'] = async (context, machine) =>
        await check.read(asReading(context), machine);
    if (check.kept === undefined || lasting === undefined) {
        return { name: check.name, read };
    }
    const last = lasting.last({
        ...check.kept,
        read: async (context, key) => await read(context, key.slice(0, key.indexOf(between))),
    });
    return {
        name: check.name,
        read: async (context, machine) =>
            await last(context, `${machine}${between}${await lasting.creation(context, machine)}`),
    };
}

// invariant: what this Mac gives Spwn is judged from its last word too, and asked for in person.
export function asked(mac: Mac, lasting: Lasting | undefined): Mac {
    const last = lasting?.last({
        fresh: given,
        name: 'needs.permissions',
        read: async (context) => await mac.permissions(context),
    });
    return {
        ask: async (context, permission) => await mac.ask(context, permission),
        permissions: async (context) =>
            await (last === undefined ? mac.permissions(context) : last(context, thisMac)),
    };
}
