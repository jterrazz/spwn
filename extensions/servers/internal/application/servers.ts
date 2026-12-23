import { historyOf, remember, thisMac, wire } from '@spwn/core/extension';
import type { Context, Machine, Upheld } from '@spwn/core/extension';

import {
    answers,
    badCheck,
    declared,
    everywhere,
    keptUp,
    never,
    notAServer,
    off,
    silent,
    stopped,
    unapproved,
    unasked,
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
    runs: boolean;
    kept: string;
    next: string;
    why: string;
};

export async function checked(context: Context, machine: Machine): Promise<string> {
    const held = await historyOf(kept, context, machine, checks);
    return held.at(-1)?.check ?? '';
}

// value: what is said of a server that is stopped and that the engine starts at its next look.
const soon = 'It is stopped. Spwn starts it within a minute.';

// value: why a server its owner asked to run is not up, or that it is started soon where nothing was tried yet.
function whyDown({ next, runs, why }: Upheld): string {
    return !runs && why === '' && next === '' ? soon : why;
}

// value: whether a machine is kept running, and why not when it is not.
async function keptAs(
    context: Context,
    machine: Machine,
    { asked: own, word }: Upheld,
): Promise<string> {
    if (machine.name() === thisMac) {
        return never;
    }
    if (!own) {
        return (await machine.fileNaming(context)) === '' ? everywhere : unapproved;
    }
    return { '': unasked, running: keptUp, stopped }[word];
}

export async function asked(context: Context, machine: Machine, check: string): Promise<string> {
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
async function read(context: Context, machine: Machine, keep = false): Promise<Server> {
    const check = await checked(context, machine);
    const held = await machine.upheld(context, keep);
    let up = false;
    if (held.runs) {
        try {
            const ran = await machine.run(context, 'true');
            up = ran.exit === 0;
        } catch {
            up = false;
        }
    }
    const health = up ? await asked(context, machine, check) : unreached;
    const how = await keptAs(context, machine, held);
    return {
        machine: machine.name(),
        server: true,
        check: shown(check),
        up,
        health,
        runs: held.runs,
        kept: how,
        next: how === keptUp ? held.next : '',
        why: how === keptUp ? whyDown(held) : '',
    };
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
// check is kept, and its owner's word to keep it running here. The check is kept once the switch is on, never before. A
// machine that runs is asked to stay up, as a start of it asks. One that stopped by itself since its owner started it is
// started at the engine's next look; one its owner stopped, or never started, is left so and kept from its next start.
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
    return await read(context, machine, true);
}

// value: what an enable would ask of a server: the check given, in place of the one kept, else the one kept, or none.
function asking(name: string, given: string, before: string): string {
    const check = given === '' ? before : given;
    const instead = given === '' || before === '' ? '' : `, in place of ${before}`;
    return check === ''
        ? 'Ask it no check: whether it answers is all Spwn says of it'
        : `Ask ${check} from ${name} every minute while it runs${instead}`;
}

// value: what an enable does of the mark: made, left as this machine's own switch or its file made it, or made this
// machine's own when only a choice for every machine made it a server.
function marking(mark: {
    readonly by: string;
    readonly name: string;
    readonly on: boolean;
    readonly own: boolean;
}): string {
    const { by, name, on, own } = mark;
    if (!on) {
        return `Mark ${name} as a server`;
    }
    return own
        ? `Leave ${name} marked as a server${by}`
        : `Mark ${name} as a server by its own switch: it is one today by a choice made for every machine`;
}

// value: what an enable does of the running of a machine: one that runs is kept so, one its owner last asked to run is
// started, and one it stopped or never started is left so.
function keeping(name: string, held: Upheld): string {
    if (held.runs) {
        return `Keep ${name} running from now on: start it when Spwn opens and when it stops by itself, until it is stopped from Spwn`;
    }
    if (held.word === 'running') {
        const why = whyDown(held);
        return why === soon ? soon : `It is stopped, and Spwn goes on trying to start it: ${why}`;
    }
    return `Start nothing now: ${name} is stopped, and is kept running from its next start`;
}

function wording(name: string, { runs, word }: Upheld): readonly string[] {
    return runs && word !== 'running' ? [`the last word on ${name}: run`] : [];
}

// value: the switch an enable writes: none where it is written, nor on This Mac, never kept, once marked.
function switching(name: string, { asked: held }: Upheld, marked: boolean): readonly string[] {
    return held || (marked && name === thisMac) ? [] : [`the switch of servers on ${name}: on`];
}

// invariant: an enable foretold is refused where the enable is: by a check that is none, and by a file that says off.
// It asks nothing of the machine, and says when Spwn starts it.
export async function enabling(
    context: Context,
    machine: Machine,
    input: { readonly check: string },
): Promise<{ readonly steps: readonly string[]; readonly writes: readonly string[] }> {
    if (input.check !== '' && !parse(input.check)[1]) {
        throw badCheck.of(machine.name());
    }
    const name = machine.name();
    const file = await machine.fileNaming(context);
    const on = await machine.turnedOn(context);
    if (file !== '' && !on) {
        throw declared.of(`${file}: servers: off`);
    }
    const before = shown(await checked(context, machine));
    const by = file === '' ? '' : `, by ${file}`;
    const held = await machine.upheld(context);
    const own = file !== '' || (await machine.turnedHere(context));
    return {
        steps: [
            marking({ by, name, on, own }),
            asking(name, input.check === '' ? '' : shown(input.check), before),
            keeping(name, held),
        ],
        writes: [
            ...switching(name, held, on && own),
            ...wording(name, held),
            ...(input.check === '' ? [] : [`servers.${checks}/${name}`]),
        ],
    };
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
    return { ...server, server: false, kept: off, next: '', why: '' };
}
