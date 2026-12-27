import { bind, Router } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { failed } from '../../../../../kernel/failure/failure.ts';
import { from, Mode } from '../../../../../kernel/failure/mode.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import type { Row as Kept, Shelf } from '../../../../../kernel/record/record.ts';
import { list as devicesList } from '../../../../device/contract/device.ts';
import type { Row } from '../../../../device/contract/device.ts';
import { ask, list as permissionsList } from '../../../../permissions/contract/permissions.ts';
import type { Permission } from '../../../../permissions/contract/permissions.ts';
import { compose } from '../../../composition.ts';
import type { Check, Given, Machines, Reporter } from '../../../composition.ts';
import type { Need, Needs } from '../../../contract/findings.ts';

export const stopped = new Mode({
    code: 'disk.stopped',
    repair: 'start it',
    type: failed,
    when: 'the machine is stopped',
});

export function checks(): readonly Check[] {
    return [
        {
            name: 'disk',
            read: async (_context, machine) => {
                if (machine === 'lab') {
                    throw stopped.of(machine);
                }
                return await Promise.resolve([
                    { repair: 'free some space', says: `${machine} is full` },
                ]);
            },
        },
        { name: 'calm', read: async () => await Promise.resolve([]) },
    ];
}

export function fleet(...names: readonly string[]): Machines {
    return async () => await Promise.resolve(names);
}

export const unlisted: Machines = async () => {
    throw await Promise.resolve(stopped.of('the host'));
};

// value: this Mac as the permissions brick answers it in a proof: the permissions in their states, every ask it was
// made, in order, and the devices its book lets in, none unless named.
export type Mac = {
    readonly asked: string[];
    readonly fails?: Error | undefined;
    readonly listed: readonly Permission[];
    readonly paired?: readonly Row[];
};

export function router(mac: Mac): Router {
    const routed = new Router();
    routed.list(
        bind(
            devicesList,
            async () =>
                await Promise.resolve({
                    broken: [],
                    changed: false,
                    devices: mac.paired ?? [],
                    fingerprint: '',
                    unchecked: false,
                }),
        ),
        bind(permissionsList, async () => {
            if (mac.fails !== undefined) {
                throw mac.fails;
            }
            return await Promise.resolve({ permissions: mac.listed });
        }),
        bind(ask, async (_context, input) => {
            mac.asked.push(input.permission);
            return await Promise.resolve({
                permission: input.permission,
                says: `System Settings is open on ${input.permission}`,
            });
        }),
    );
    return routed;
}

export function states(local: string, login: string): readonly Permission[] {
    return [
        {
            name: 'Local Network',
            place: 'Privacy & Security, Local Network',
            reason: 'Spwn reaches the VMs it runs on this Mac.',
            required: true,
            state: local,
        },
        {
            name: 'Open at login',
            place: 'General, Login Items',
            reason: 'Spwn opens when you log in.',
            required: false,
            state: login,
        },
    ];
}

export function handlerOf(handlers: readonly Handler[], name: string): Handler {
    const found = handlers.find((one) => one.meta().name === name);
    if (found === undefined) {
        throw new Error(`no call ${name}`);
    }
    return found;
}

// value: what a call of a brick composed from what was given answers an input, as the wire carries it, or the failure
// it threw.
export async function invoke(
    given: Given,
    name: string,
    input: string,
    context: Context = background(),
): Promise<readonly [written: string, error: unknown]> {
    try {
        return [
            marshal(await handlerOf(compose(given).calls, name).invoke(context, input)),
            undefined,
        ];
    } catch (error) {
        return ['', error];
    }
}

function isNeeds(_read: unknown): _read is Needs {
    return true;
}

// value: what `needs.list` answered, as the brick hands it.
export function needsFrom(read: unknown): Needs {
    if (!isNeeds(read)) {
        throw new Error('needs.list answers no needs');
    }
    return read;
}

// value: the needs a call of `needs.list` answers, as the brick hands them.
export async function needsOf(handlers: readonly Handler[], input = ''): Promise<Needs> {
    return needsFrom(await handlerOf(handlers, 'needs.list').invoke(background(), input));
}

export async function listed(given: Given): Promise<Needs> {
    return await needsOf(compose(given).calls);
}

// value: the first need a list holds, or an empty one when it holds none, so a proof that finds none fails on what it
// compares.
export async function firstNeed(given: Given): Promise<Need> {
    const { needs } = await listed(given);
    return needs[0] ?? need({});
}

// value: the input of a call that names one need, as the wire carries it.
export function id(of: Need): string {
    return `{"id":"${of.id}"}`;
}

export function code(error: unknown): string {
    return error === undefined ? '' : from(error).mode.code;
}

export function need(given: Partial<Need>): Need {
    return {
        check: '',
        cleared: false,
        from: '',
        id: '',
        machine: '',
        repair: '',
        says: '',
        tone: '',
        unread: false,
        ...given,
    };
}

// value: a Mac of the proofs that reports what a far Mac may report, the worst it can.
export function reporter(name: string, ...reports: readonly Need[]): Reporter {
    return { mac: name, read: async () => await Promise.resolve(reports) };
}

export function reporting(...reporters: readonly Reporter[]): () => readonly Reporter[] {
    return () => reporters;
}

// value: a book of the proofs: the devices it lets in, on a Mac whose permissions are all given.
export function book(...rows: readonly Row[]): Router {
    return router({ asked: [], listed: states('granted', 'granted'), paired: rows });
}

export function device(name: string, fingerprint = ''): Row {
    return { channels: [], fingerprint, name, paired: '' };
}

// value: what a list says of each need, as "from machine: says", in its order.
export function said(needs: Needs): readonly string[] {
    return needs.needs.map((one) => `${one.from} ${one.machine}: ${one.says}`);
}

// value: what a list says of each need this Mac read of what a device tried, as "tone: says".
export function intrusions(needs: Needs): readonly string[] {
    return needs.needs
        .filter((one) => one.check === 'link')
        .map((one) => `${one.tone}: ${one.says}`);
}

// value: a memory whose stores cannot be listed.
export function unreadable(shelf: Process): Shelf {
    return {
        all: async (context) => await shelf.all(context),
        amend: async (context, store, key, change) => {
            await shelf.amend(context, store, key, change);
        },
        delete: async (context, store, key) => {
            await shelf.delete(context, store, key);
        },
        empty: async (context, ...stores) => {
            await shelf.empty(context, ...stores);
        },
        get: async (context, store, key) => await shelf.get(context, store, key),
        list: async (): Promise<readonly Kept[]> => {
            throw await Promise.resolve(new Error('the memory cannot be read'));
        },
        put: async (context, store, key, document) => {
            await shelf.put(context, store, key, document);
        },
        rekey: async (context, moves) => {
            await shelf.rekey(context, moves);
        },
    };
}
