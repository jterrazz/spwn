import {
    tooLong,
    rootUnsupervised as unsupervisedBySystem,
} from '../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../engine/system/contract/local.ts';
import type { Admin, Authorized } from '../../../../engine/system/contract/root.ts';
import type { AsRoot } from '../../../../extension/key.ts';
import type { Machine, Ran } from '../../../../extension/machine.ts';
import { isGiven } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Changed, Done } from '../../contract/documents.ts';
import {
    escalates,
    rootKept,
    rootRefused,
    rootUnsupervised,
    sourceChanged,
    stepFailed,
    unknownWrites,
} from '../../contract/modes.ts';
import { brewed } from '../domain/method.ts';
import { checked, still } from './exact.ts';
import type { Act } from './planning.ts';
import { errorOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { lists } from './refreshed.ts';

// value: what a plan's steps did: the steps that ran, what each answered, the failure that stopped them, and whether
// that failure is a guard of an admin step killed, after which nothing of the machine is read again.
export type Carried = {
    readonly changed: Changed;
    readonly outputs: readonly string[];
    readonly failed: Error | undefined;
    readonly unsupervised: boolean;
};

export function command(step: Step): Command {
    const [program = '', ...args] = step.run();
    return { args, program };
}

// invariant: a plan that holds a step whose writes cannot be said, or a step of a plugin planned again since its file
// changed, runs only once a person gave the word for it; the night never gives it, so there a changed plugin is
// `plugins.source-changed` and nothing of the plan runs (DECISIONS "2026-12-10 — FLEET-CONSENT").
export function asked(context: Context, acts: readonly Act[]): void {
    const changed = acts.find((act) => act.changed !== undefined);
    if (changed !== undefined && !isGiven(context)) {
        throw sourceChanged.of(
            `${changed.plugin}: it changed since its install, and its new steps run only on the word of a person who read the plan`,
        );
    }
    for (const act of acts) {
        const [why, unknown] = act.step.unknown();
        if (unknown && !isGiven(context)) {
            throw unknownWrites.of(`${act.plugin}: ${act.step.does()}: ${why}`);
        }
    }
}

// value: the names in a shell's words: `curl x | /usr/bin/sudo sh` names /usr/bin/sudo.
function namesIn(word: string): readonly string[] {
    return word.split(/[^\p{L}\p{Nd}._/+-]+/u).filter((one) => one !== '');
}

// invariant: a step that is no admin step runs as the user, judged by the guard of `core/engine/system` that judges
// the engine's own steps. One whose program, or any name in the words it runs, is a program that reaches root by
// itself refuses the whole plan before anything runs; with no guard handed, every such step does.
export function asUser(handed: Handed, acts: readonly Act[]): void {
    for (const act of acts.filter((one) => !one.step.root())) {
        const guard = handed.escalates;
        const words = act.fetched ? act.step.run().slice(0, -1) : act.step.run();
        if (guard === undefined || words.some((word) => namesIn(word).some(guard))) {
            throw escalates.of(`${act.plugin}: ${act.step.does()}`);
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
    if (first === undefined) {
        return false;
    }
    const ran = await machine.run(context, 'uname', '-s');
    if (ran.output.trim() !== 'Darwin') {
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
        return await given.root(context, act.step);
    }
    const { confine } = given.handed;
    if (given.mac && confined(act) && confine !== undefined) {
        return await given.machine.run(context, ...confine(act.step.run()));
    }
    return await given.machine.run(context, ...act.step.run());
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
// that does not succeed stops the rest; what ran is answered with the failure. An admin step whose guard was killed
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
    const answer = (failed: Error | undefined, killed = false): Carried => ({
        changed: { machine: given.machine.name(), steps },
        failed,
        outputs,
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
        let ran: Ran;
        try {
            ran = await ranOf(context, given, act);
        } catch (error) {
            return unsupervised(error)
                ? answer(rootUnsupervised.because(given.machine.name(), error), true)
                : answer(stepFailed.because(`${act.plugin}: ${act.step.does()}`, error));
        }
        if (ran.exit !== 0) {
            return answer(
                stepFailed.of(`${act.plugin}: ${act.step.does()} (exit ${String(ran.exit)})`),
            );
        }
        steps.push(doneOf(act));
        outputs.push(ran.output.trim());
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
// first step: refused, no step runs. Its steps run in order, the first that does not succeed stops the rest, and the
// rights are given back when it ends, however it ends. On a Mac every script that is no admin step runs confined by
// the sandbox of macOS, so a program it starts by itself, at any depth, never reaches root nor draws a password
// dialog; with no confinement handed, a plan with such a step is refused there before anything runs. A step of a
// manager, brew or apt, runs the program its words name and is not confined: Homebrew starts a sandbox of its own,
// which macOS refuses inside another. What the plan does before its first change (the re-ask of each version it
// shows, the records it begins) is `ready`: before root is asked, or, for a plan that refreshes a manager's lists
// first, once that refresh ran; a refresh that fails, or a `ready` that refuses after it, refuses the call whole,
// the rights given back, before any record is written or any other step runs.
export async function run(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: { readonly acts: readonly Act[]; readonly ready: () => Promise<void> },
): Promise<Carried> {
    const { acts, ready } = plan;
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
        return { exit: done.exit, output: done.output };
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
    } catch (error) {
        await rights?.end(context).catch(() => undefined);
        throw error;
    }
    const later = await carry(context, given, rest);
    const did: Carried = {
        ...later,
        changed: { ...later.changed, steps: [...listed.changed.steps, ...later.changed.steps] },
        outputs: [...listed.outputs, ...later.outputs],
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
