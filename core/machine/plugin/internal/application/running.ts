import {
    tooLong,
    rootUnsupervised as unsupervisedBySystem,
} from '../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../engine/system/contract/local.ts';
import type { Admin, Authorized } from '../../../../engine/system/contract/root.ts';
import type { AsRoot } from '../../../../extension/key.ts';
import type { Machine, Ran } from '../../../../extension/machine.ts';
import { isGiven } from '../../../../kernel/confirmation/confirmation.ts';
import { managerOutput } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Changed, Done } from '../../contract/documents.ts';
import {
    escalates,
    rootKept,
    rootRefused,
    rootUnsupervised,
    stepFailed,
    unknownWrites,
} from '../../contract/modes.ts';
import { brewed } from '../domain/method.ts';
import { lastSaid } from '../domain/said.ts';
import { checked, signedOutStep, still } from './exact.ts';
import { asUser, titleOf } from './guarding.ts';
import type { Act } from './planning.ts';
import { errorOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { lists } from './refreshed.ts';
import { osOf } from './system.ts';

// value: what a plan's steps did: the steps that ran, what each answered, the failure that stopped them, whether it is a
// guard of an admin step killed, after which nothing is read again, and each act that ran to its end, as it ran.
export type Carried = {
    readonly changed: Changed;
    readonly outputs: readonly string[];
    readonly failed: Error | undefined;
    readonly unsupervised: boolean;
    readonly ran: readonly Act[];
};

export function command(step: Step): Command {
    const [program = '', ...args] = step.run();
    return { args, program };
}

// invariant: a script that failed says why in its own words, the end of its errors (`lastSaid`), in the failure and in
// the journal; what it printed on its output, its body and what it ran with are told in neither. A script that wrote
// nothing there is told by its exit alone.
function heard(context: Context, act: Act, ran: Ran): Ran {
    const said = ran.exit === 0 || !act.step.unknown()[1] ? '' : lastSaid(ran.errors ?? '');
    if (said === '') {
        return ran;
    }
    managerOutput(context, { output: said });
    throw new Error(`exit ${String(ran.exit)}: ${said}`);
}

// invariant: a plan that holds a step whose writes cannot be said runs only once the owner gave the word for it.
export function asked(context: Context, acts: readonly Act[]): void {
    for (const act of acts) {
        const [why, unknown] = act.step.unknown();
        if (unknown && !isGiven(context)) {
            throw unknownWrites.of(`${act.plugin}: ${act.step.does()}: ${why}`);
        }
    }
}

// value: whether a step runs confined on a Mac: a script, whose writes are not declared, that is no admin step.
function confined(act: Act): boolean {
    return act.step.unknown()[1] && !act.step.root();
}

// value: whether the plan's scripts run on a Mac, read once and only when the plan has one; on a Mac with no
// confinement handed, the plan is refused.
export async function onMac(
    context: Context,
    handed: Handed,
    machine: Machine,
    acts: readonly Act[],
): Promise<boolean> {
    const first = acts.find(confined);
    if (first === undefined || (await osOf(context, machine, handed.wait)) !== 'macos') {
        return false;
    }
    if (handed.confine === undefined) {
        throw escalates.of(`${first.plugin}: ${first.step.does()}`);
    }
    return true;
}

// value: whether a failure says, along its chain, that what an admin step started may still run as root: its guard
// was killed before it ended it, or the step ran past its bound in a guest (`system.too-long`).
function unsupervised(error: unknown): boolean {
    for (let at: unknown = error; held(at) !== undefined; at = held(at)?.unwrap()) {
        const code = held(at)?.mode.code;
        if (code === unsupervisedBySystem.code || code === tooLong.code) {
            return true;
        }
    }
    return false;
}

async function ranOf(
    context: Context,
    given: {
        readonly handed: Handed;
        readonly machine: Machine;
        readonly mac: boolean;
        readonly root: AsRoot;
    },
    act: Act,
): Promise<Ran> {
    if (act.step.root()) {
        return heard(context, act, await given.root(context, act.step));
    }
    const { confine } = given.handed;
    if (given.mac && confined(act) && confine !== undefined) {
        return heard(context, act, await given.machine.run(context, ...confine(act.step.run())));
    }
    return heard(context, act, await given.machine.run(context, ...act.step.run()));
}

// value: one step as an answer says it, a plan's and a step that ran alike: the words a person approves, whether it
// runs as root, and the files it may change, or why it cannot say them.
export function doneOf(act: Act): Done {
    const [why, unknown] = act.step.unknown();
    return {
        does: act.step.does(),
        plugin: act.plugin,
        writes: act.step.files(),
        ...(act.step.root() ? { root: true } : {}),
        ...(unknown ? { unknown: why } : {}),
    };
}

// invariant: a step of Homebrew, which installs no cask nor formula at a version, asks Homebrew again just before it
// runs: a cask or a formula no longer held at the version the plan named refuses it, and nothing runs after it.
async function stillHeld(context: Context, machine: Machine, act: Act): Promise<Error | undefined> {
    if (!brewed(act.exact?.way ?? '')) {
        return undefined;
    }
    try {
        await still(context, machine, [act]);
        return undefined;
    } catch (error) {
        return errorOf(error);
    }
}

// invariant: the steps run in order, an admin step through root alone and on a Mac a script confined, and the first
// that does not succeed stops the rest; what ran is answered with the failure, `plugins.signed-out` when its manager
// says no account is signed in (`signedOutStep`). An admin step whose guard was killed
// is `plugins.root-unsupervised`: nothing runs after it. A step of Homebrew asks it again first, and a step whose
// manager an earlier step installed asks it for the first time there (`checked`), refused before it runs.
export async function carry(
    context: Context,
    given: {
        readonly handed: Handed;
        readonly machine: Machine;
        readonly mac: boolean;
        readonly root: AsRoot;
    },
    acts: readonly Act[],
): Promise<Carried> {
    const steps: Done[] = [];
    const outputs: string[] = [];
    const ran: Act[] = [];
    const answer = (failed: Error | undefined, killed = false): Carried => ({
        changed: { machine: given.machine.name(), steps },
        failed,
        outputs,
        ran,
        unsupervised: killed,
    });
    for (const planned of acts) {
        let act: Act;
        try {
            act = await checked(context, given.machine, planned);
        } catch (error) {
            return answer(errorOf(error));
        }
        const moved =
            planned.later === undefined ? await stillHeld(context, given.machine, act) : undefined;
        if (moved !== undefined) {
            return answer(moved);
        }
        let done: Ran;
        try {
            done = await ranOf(context, given, act);
        } catch (error) {
            return unsupervised(error)
                ? answer(rootUnsupervised.because(given.machine.name(), error), true)
                : answer(stepFailed.because(`${act.plugin}: ${titleOf(act.step)}`, error));
        }
        if (!act.step.unknown()[1] && act.data !== true) {
            managerOutput(context, done);
        }
        if (done.exit !== 0) {
            return answer(
                signedOutStep(given.machine, act, done.output) ??
                    stepFailed.of(
                        `${act.plugin}: ${titleOf(act.step)} (exit ${String(done.exit)})`,
                    ),
            );
        }
        steps.push(doneOf(act));
        outputs.push(done.output.trim());
        ran.push(act);
    }
    return answer(undefined);
}

async function authorized(
    context: Context,
    handed: Handed,
    machine: Machine,
    acts: readonly Act[],
): Promise<Authorized | undefined> {
    const admin: Admin[] = acts
        .filter((act) => act.step.root())
        .map((act) => ({ command: command(act.step), does: `${act.plugin}: ${act.step.does()}` }));
    if (admin.length === 0) {
        return undefined;
    }
    if (handed.root === undefined) {
        throw rootRefused.of(machine.name());
    }
    try {
        const port = await handed.root(context, machine);
        return await port.authorize(context, admin);
    } catch (error) {
        throw rootRefused.because(machine.name(), error);
    }
}

// invariant: a plan with admin steps names them all and asks the port of root of the machine named, once, before its
// first step: refused, no step runs. Its steps run in order, the first that fails stops the rest, and the rights are
// given back however it ends. On a Mac a script that is no admin step runs confined by macOS's sandbox, so nothing it
// starts reaches root or draws a password dialog; with no confinement handed, such a plan is refused. A manager's
// step, brew's or apt's, is not confined: macOS refuses Homebrew's own sandbox inside another. `ready` asks each
// manager again before root is asked, or once a refresh of its lists ran; `begun` writes the plan's records only once
// the rights were given, so a plan refused root leaves none begun; either refusing refuses the call, the rights back.
export async function run(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: Readonly<Record<'begun' | 'ready', () => Promise<void>>> & {
        readonly acts: readonly Act[];
    },
): Promise<Carried> {
    const { acts, begun, ready } = plan;
    const [first, rest] = lists(acts);
    if (first.length === 0) {
        await ready();
    }
    asUser(handed, acts);
    const mac = await onMac(context, handed, machine, acts);
    const rights = await authorized(context, handed, machine, acts);
    const root: AsRoot = async (ran, step) => {
        if (rights === undefined) {
            throw rootRefused.of(`${machine.name()}: ${step.does()}`);
        }
        const done = await rights.run(ran, command(step));
        return { exit: done.exit, output: done.output, errors: done.errors };
    };
    const given = { handed, mac, machine, root };
    const listed = await carry(context, given, first);
    try {
        if (listed.failed !== undefined) {
            throw listed.failed;
        }
        if (first.length > 0) {
            await ready();
        }
        await begun();
    } catch (error) {
        await rights?.end(context).catch(() => undefined);
        throw error;
    }
    const later = await carry(context, given, rest);
    const did: Carried = {
        ...later,
        changed: { ...later.changed, steps: [...listed.changed.steps, ...later.changed.steps] },
        outputs: [...listed.outputs, ...later.outputs],
        ran: [...listed.ran, ...later.ran],
    };
    try {
        await rights?.end(context);
    } catch (error) {
        return did.failed === undefined
            ? { ...did, failed: rootKept.because(machine.name(), error) }
            : did;
    }
    return did;
}

// value: whether every step of a plugin ran to its end in a plan.
export function finished(acts: readonly Act[], changed: Changed): (plugin: string) => boolean {
    return (plugin) =>
        changed.steps.filter((step) => step.plugin === plugin).length ===
        acts.filter((act) => act.plugin === plugin).length;
}
