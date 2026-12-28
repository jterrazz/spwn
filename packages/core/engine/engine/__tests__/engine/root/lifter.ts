import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension, Grant } from '../../../../../extension/extension.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { writes } from '../../../../../extension/vocabulary.ts';
import type { Step } from '../../../../../extension/vocabulary.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import type { Authorized, RootPort } from '../../../../system/contract/root.ts';
import { over } from '../../../composition.ts';
import type { Core, Spaces } from '../../../composition.ts';
import { awake } from '../opened.ts';

// value: what a port of root of the proofs heard: each plan's steps, each command run, each end, and how many times it
// was asked to authorize.
export type Heard = { asked: number; said: string[] };

// value: a port of root that writes what it was asked, and runs every command it is handed with the status 0.
export function portOf(heard: Heard): RootPort {
    const authorized: Authorized = {
        end: async () => {
            heard.said.push('ended');
            await Promise.resolve();
        },
        run: async (_context, command) => {
            heard.said.push(`root: ${[command.program, ...(command.args ?? [])].join(' ')}`);
            return await Promise.resolve({ errors: '', exit: 0, output: '' });
        },
    };
    return {
        authorize: async (_context, steps) => {
            heard.asked += 1;
            for (const step of steps) {
                const words = [step.command.program, ...(step.command.args ?? [])].join(' ');
                heard.said.push(`asked: ${step.does} (${words})`);
            }
            return await Promise.resolve(authorized);
        },
    };
}

async function unreached(): Promise<never> {
    return await Promise.reject(new Error('not reached'));
}

// value: the machine a key is planned for, of which the engine reads the name alone.
export function named(name: string): Machine {
    return {
        address: unreached,
        configuration: () => new Map(),
        engine: () => 0,
        entries: unreached,
        facts: () => ({ arch: '', distro: '', like: [], role: 'guest', system: '', version: '' }),
        guest: () => true,
        mark: () => '',
        now: () => '1970-01-01T00:00:00.000Z',
        history: unreached,
        home: unreached,
        installed: unreached,
        installedEach: unreached,
        name: () => name,
        read: unreached,
        readEach: unreached,
        remember: unreached,
        remove: unreached,
        root: unreached,
        run: unreached,
        runGiven: unreached,
        turn: unreached,
        fileNaming: unreached,
        turnedHere: unreached,
        upheld: unreached,
        turnedOn: unreached,
    };
}

// value: a plan of the proofs that can be changed after it was handed, as a part could change its own.
export type Plan = { name: string; does: Step[]; undo: Step[] };

// value: a plan of the proofs, of a step that sets and a step that takes it back, each running the program named.
export function raise(name: string, program: string): Plan {
    return {
        does: [writes('raise it', [program, '-a', '1']).asRoot()],
        name,
        undo: [writes('lower it', [program, '-a', '0']).asRoot()],
    };
}

const lifted = {
    answers: wire.document('', {}),
    errors: [],
    example: 'lifter lift dev raise',
    inputs: { plan: { help: 'the plan to run as root', how: 'argument' } },
    mark: 'acts',
    name: 'lifter.lift',
    summary: 'Ask the engine to run one declared plan as root.',
} as const;

async function failureOf(done: Promise<void>): Promise<Error | undefined> {
    try {
        await done;
        return undefined;
    } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
    }
}

// invariant: a part asks for a plan, runs it and ends it, and answers the first failure of the two.
async function ask(context: Context, machine: Machine, plan: string): Promise<void> {
    const rooted = await machine.root(context, plan);
    const ran = await failureOf(rooted.run(context));
    const ended = await failureOf(rooted.end(context));
    const first = ran ?? ended;
    if (first !== undefined) {
        throw first;
    }
}

// value: how a lifter of the proofs is commanded, and where it writes the name of the machine it opens on.
export type Lifting = { readonly far?: boolean; readonly opened?: string[] };

// value: a part of the proofs that asks the engine for the plan it is told, runs it and ends it, and asks for its
// plan `lower` as the engine opens, writing the machine it opens on; its command is far when it is told so.
export function lifter(grants: readonly Grant[], plans: Plan[], lifting: Lifting = {}): Extension {
    return {
        admin: plans,
        calls: [
            defineCall({
                declaration: lifted,
                run: async (context, machine, input) => {
                    await ask(context, machine, input.plan);
                    return {};
                },
                command: { far: lifting.far ?? false, on: 'machine', refuses: [] },
            }),
        ],
        grants,
        name: 'lifter',
        opens: async (context, machine) => {
            lifting.opened?.push(machine.name());
            await ask(context, machine, 'lower');
        },
        space: machineSpace,
        summary: 'A part of the proofs that asks the engine for a plan of admin steps.',
    };
}

// value: the port of root the proofs hand the engine for every machine, or none.
export type Reach = ((context: Context, machine: Machine) => Promise<RootPort>) | undefined;

// value: the engine composed over one part, every machine there, and the port of root handed.
export function rootCore(reach: Reach, part: Extension, spaces: Spaces = {}): Core {
    return over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, machine) => await Promise.resolve(machine),
            }),
            root: () => reach,
            ...spaces,
        },
        part,
    );
}

// value: what the command line refused, asked on the program composed in the context given.
export async function refusedIn(
    context: Context,
    core: Core,
    ...args: readonly string[]
): Promise<string> {
    const { calls } = await awake(core);
    const told = await new Program({ calls, name: 'spwn' }).told(context, args);
    return told[2];
}

// value: what the command line refused, asked on the program composed by This Mac's own face.
export async function refusedOf(core: Core, ...args: readonly string[]): Promise<string> {
    return await refusedIn(background(), core, ...args);
}

// value: the engine composed over the part with the port handed, then asked for the plan on `dev`: what it refused,
// or what refused its composition.
export async function lift(
    reach: Reach,
    part: Extension,
    plan: string,
): Promise<readonly [refused: string, composed: unknown]> {
    let core: Core;
    try {
        core = rootCore(reach, part);
    } catch (error) {
        return ['', error];
    }
    return [await refusedOf(core, 'lifter', 'lift', '--on', 'dev', plan), undefined];
}

// value: the context of a call a paired device asked through the link.
export function far(): ReturnType<typeof background> {
    return admitting(background(), {
        channels: [],
        fingerprint: 'SHA256:phone',
        name: 'phone',
        paired: '',
    });
}
