import { historyOf, remember, wire } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import {
    answers,
    badCheck,
    declared,
    notAServer,
    silent,
    unreached,
    unset,
} from '../../contract/servers.ts';
import { parse, probe, shown } from '../domain/check.ts';

// value: the history that keeps the check of a server, its last word alone, kept when the server is disabled so the
// next enable finds it.
export const checks = 'check';

const kept = wire.document('', { check: wire.text() });

export type Server = {
    machine: string;
    server: boolean;
    check: string;
    up: boolean;
    health: string;
};

async function checked(context: Context, machine: Machine): Promise<string> {
    const held = await historyOf(kept, context, machine, checks);
    return held.at(-1)?.check ?? '';
}

async function asked(context: Context, machine: Machine, check: string): Promise<string> {
    const [parsed, set] = parse(check);
    if (!set) {
        return unset;
    }
    try {
        const ran = await machine.run(context, ...probe(parsed));
        return ran.exit === 0 ? answers : silent;
    } catch {
        return silent;
    }
}

// invariant: a server answers when a command runs on it; its check is asked only then, from the machine itself, and
// a check that does not answer is said, never acted on. The check is asked whole and answered cut before its query and
// its fragment (`shown`), so what one may hold never leaves the engine.
async function read(context: Context, machine: Machine): Promise<Server> {
    const check = await checked(context, machine);
    let up = false;
    try {
        const ran = await machine.run(context, 'true');
        up = ran.exit === 0;
    } catch {
        up = false;
    }
    const health = up ? await asked(context, machine, check) : unreached;
    return { machine: machine.name(), server: true, check: shown(check), up, health };
}

// invariant: whether a machine is a server is its switch of this extension, read and turned through the handle, in
// the order the engine reads it: the file it follows, then the memory, then off.
export async function list(context: Context, machine: Machine): Promise<{ servers: Server[] }> {
    if (!(await machine.turnedOn(context))) {
        return { servers: [] };
    }
    return { servers: [await read(context, machine)] };
}

// invariant: a check that is none is refused before anything changes, said by the machine it was given for, never by
// its own words, which may hold a secret. A machine whose file names the extension is
// refused when the file says off, and changes nothing; when the file says on, it is a server already, and only its
// check is kept. The check is kept once the switch is on, never before.
export async function enable(
    context: Context,
    machine: Machine,
    input: { readonly check: string },
): Promise<Server> {
    if (input.check !== '' && !parse(input.check)[1]) {
        throw badCheck.of(machine.name());
    }
    const file = await machine.turn(context, true);
    if (file !== '' && !(await machine.turnedOn(context))) {
        throw declared.of(`${file}: servers: off`);
    }
    if (input.check !== '') {
        await remember(context, machine, checks, { check: input.check });
    }
    return await read(context, machine);
}

// invariant: a disable turns the switch off and changes nothing else: the machine keeps running, it is only read, and
// its check and every history are kept. A machine that is no server, and one whose file says it is, are refused, and
// nothing changes.
export async function disable(context: Context, machine: Machine): Promise<Server> {
    if (!(await machine.turnedOn(context))) {
        throw notAServer.of(machine.name());
    }
    const file = await machine.turn(context, false);
    if (file !== '') {
        throw declared.of(`${file}: servers: on`);
    }
    const server = await read(context, machine);
    return { ...server, server: false };
}
