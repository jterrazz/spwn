import { historyOf, program, remember, thisMac, wire } from '@spwn/core/extension';
import type { Context, Fanned, Machine, Upheld } from '@spwn/core/extension';

import {
    answers,
    badCheck,
    declared,
    keptUp,
    never,
    noCurl,
    noNc,
    notAServer,
    off,
    silent,
    stopped,
    unapproved,
    unasked,
    unmarked,
    unreached,
    unread,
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

type Listed = { readonly servers: readonly Server[] };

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

// value: why a machine marked with nobody's yes is not kept, where a file is what marks it.
async function whyMarked(context: Context, machine: Machine): Promise<string> {
    const file = await machine.fileNaming(context);
    return file === ''
        ? ''
        : `${file} still says \`servers: on\`, which starts nothing until a person runs \`${program} servers enable\``;
}

// value: whether a machine is kept running, and why not when it is not.
function keptAs(machine: Machine, { asked: approved, word }: Upheld): string {
    if (machine.name() === thisMac) {
        return never;
    }
    if (!approved) {
        return unapproved;
    }
    return { '': unasked, running: keptUp, stopped }[word];
}

// value: how a machine ends a command whose program it does not have.
const unfound = 127;

export async function asked(context: Context, machine: Machine, check: string): Promise<string> {
    const [parsed, set] = parse(check);
    if (!set) {
        return unset;
    }
    try {
        const ran = await machine.run(context, ...probe(parsed));
        if (ran.exit === unfound) {
            return parsed.url === '' ? noNc : noCurl;
        }
        return ran.exit === 0 ? answers : silent;
    } catch {
        return silent;
    }
}

// invariant: a server answers when a command runs on it; its check is asked only then, from the machine itself, and
// a check that does not answer is said, never acted on. The check is asked whole and answered cut before its query and
// its fragment (`shown`), so what one may hold never leaves the engine.
async function read(context: Context, machine: Machine, keep?: true): Promise<Server> {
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
    const how = keptAs(machine, held);
    const why = how === unapproved ? await whyMarked(context, machine) : '';
    return {
        machine: machine.name(),
        server: true,
        check: shown(check),
        up,
        health,
        runs: held.runs,
        kept: how,
        next: how === keptUp ? held.next : '',
        why: how === keptUp ? whyDown(held) : why,
    };
}

// invariant: whether a machine is a server is its switch of this extension, read and turned through the handle, in
// the order the engine reads it: the file it follows, then the memory, then off.
export async function list(context: Context, machine: Machine): Promise<Listed> {
    if (!(await machine.turnedOn(context))) {
        return { servers: [] };
    }
    return { servers: [await read(context, machine)] };
}

// invariant: every machine's servers in one list; one that could not be read is a row that says so and why, never left out.
export function joined(answered: readonly Fanned<Listed>[]): Listed {
    return {
        servers: answered.flatMap((one) =>
            'answer' in one
                ? one.answer.servers
                : [
                      {
                          check: '',
                          health: unread,
                          kept: '',
                          machine: one.machine,
                          next: '',
                          runs: false,
                          server: false,
                          up: false,
                          why: one.failure,
                      },
                  ],
        ),
    };
}

// invariant: a check that is none is refused before anything changes, said by the machine it was given for, never by
// its own words, which may hold a secret. A machine whose file names the extension is
// refused when the file says off, and changes nothing; when the file says on, it is a server already, and only its
// check is kept, and the yes to keep it running. The check is kept once the switch is on, never before. A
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
        if (why === soon) {
            return soon;
        }
        return held.next === ''
            ? `It is stopped. Spwn starts it once this has changed: ${why}`
            : `It is stopped, and Spwn goes on trying to start it: ${why}`;
    }
    return `Start nothing now: ${name} is stopped, and is kept running from its next start`;
}

// value: what an enable writes of how a machine is kept: the yes, where none stands, and its owner's last word.
function wording(name: string, { asked: approved, runs, word }: Upheld): readonly string[] {
    return [
        ...(approved || name === thisMac ? [] : [`the yes to keep ${name} running`]),
        ...(runs && word !== 'running' ? [`the last word on ${name}: run`] : []),
    ];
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
            ...(on && own ? [] : [`the switch of servers on ${name}: on`]),
            ...wording(name, held),
            ...(input.check === '' ? [] : [`servers.${checks}/${name}`]),
        ],
    };
}

async function letGo(context: Context, machine: Machine): Promise<Server> {
    const file = await machine.fileNaming(context);
    if (file === '' || !(await machine.turnedOn(context))) {
        throw unmarked.of(machine.name());
    }
    await machine.upheld(context, false);
    return await read(context, machine);
}

// invariant: a disable is the last word of who says it: the yes to keep the machine running is taken back first, then its
// switch is turned off, where no file decides it. A file that says on still marks the machine, and the answer says so;
// nothing starts it. The machine keeps running, and its check and every history are kept.
// One asked by its file takes the yes alone, and is refused before anything changes once no file makes it a server.
export async function disable(
    context: Context,
    machine: Machine,
    input: { readonly 'by-file': string },
): Promise<Server> {
    if (input['by-file'] === 'true') {
        return await letGo(context, machine);
    }
    const on = await machine.turnedOn(context);
    await machine.upheld(context, false);
    if (!on) {
        throw notAServer.of(machine.name());
    }
    const file = await machine.turn(context, false);
    const server = await read(context, machine);
    return file === '' ? { ...server, server: false, kept: off, next: '', why: '' } : server;
}
