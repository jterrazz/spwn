import {
    tooLong,
    rootUnsupervised as unsupervisedBySystem,
} from '../../../../engine/system/contract/errors.ts';
import { ranStep } from '../../../../extension/given.ts';
import type { AsRoot } from '../../../../extension/key.ts';
import type { Machine, Ran } from '../../../../extension/machine.ts';
import { isGiven } from '../../../../kernel/confirmation/confirmation.ts';
import { managerOutput } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Changed, Done, Install } from '../../contract/documents.ts';
import {
    escalates,
    rootKept,
    rootRefused,
    rootUnsupervised,
    stepFailed,
    unknownWrites,
} from '../../contract/modes.ts';
import { brewed } from '../domain/method.ts';
import { besideNow } from './alongside.ts';
import type { Foretold } from './alongside.ts';
import { authorized, command } from './authorizing.ts';
import { checked, signedOutStep, still } from './exact.ts';
import { asUser, titleOf } from './guarding.ts';
import { heard } from './hearing.ts';
import type { Act } from './planning.ts';
import { errorOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { broughtBy } from './receipts.ts';
import type { LeftCopy } from './receipts.ts';
import { beginning, lists } from './refreshed.ts';
import { repeated } from './repeating.ts';
import { after, before, stayed } from './settling.ts';
import { claimed, renewed } from './sharing.ts';
import { inTheWay } from './simulated.ts';
import { osOf } from './system.ts';

// value: what a plan's steps did: the steps that ran, what each answered, the failure that stopped them, whether it is a
// guard of an admin step killed, after which nothing is read again, each act that ran to its end, as it ran, and the
// copies an update left, those its plan left first.
export type Carried = {
    readonly changed: Changed;
    readonly outputs: readonly string[];
    readonly failed: Error | undefined;
    readonly unsupervised: boolean;
    readonly records: readonly Install[];
    readonly left: readonly LeftCopy[];
};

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

async function started(context: Context, given: Execution, act: Act): Promise<Ran> {
    beginning(context, act);
    if (act.step.root()) {
        return await given.root(context, act.step);
    }
    const { confine } = given.handed;
    if (given.mac && confined(act) && confine !== undefined) {
        return await ranStep(context, given.machine, act.step, confine(act.step.run()));
    }
    return await ranStep(context, given.machine, act.step);
}

async function ranOf(context: Context, given: Execution, act: Act): Promise<Ran> {
    const ran = await started(context, given, act);
    return heard(context, act, repeated(act, ran));
}

// value: one step as an answer says it, a plan's and a step that ran alike: the words a person approves, whether it
// runs as root, and the files it may change, or why it cannot say them.
export function doneOf(act: Pick<Act, 'plugin' | 'step'>): Done {
    const [why, unknown] = act.step.unknown();
    return {
        does: act.step.does(),
        plugin: act.plugin,
        writes: act.step.files(),
        ...(act.step.root() ? { root: true } : {}),
        ...(unknown ? { unknown: why } : {}),
    };
}

export type Execution = {
    readonly handed: Handed;
    readonly machine: Machine;
    readonly mac: boolean;
    readonly root: AsRoot;
    // value: for an update alone, the copies its plan left.
    readonly update?: readonly LeftCopy[] | undefined;
};

async function execute(context: Context, given: Execution, act: Act): Promise<Ran> {
    const done = await ranOf(context, given, act).catch((error: unknown) => {
        throw unsupervised(error)
            ? rootUnsupervised.because(given.machine.name(), error)
            : stepFailed.because(`${act.plugin}: ${titleOf(act.step)}`, error);
    });
    if (!act.step.unknown()[1] && act.data !== true) {
        managerOutput(context, done);
    }
    if (done.exit !== 0) {
        throw (
            signedOutStep(given.machine, act, done.output) ??
            (await inTheWay(context, given.machine, act, done)) ??
            stepFailed.of(`${act.plugin}: ${titleOf(act.step)} (exit ${String(done.exit)})`)
        );
    }
    return done;
}

// invariant: a step can also bring, as a dependency, a package a later step names. Each new copy gets its receipt now.
async function received(
    context: Context,
    given: Execution,
    records: Map<string, Install>,
    step: Readonly<Record<'brought' | 'mine', (one: Act) => boolean>> & {
        readonly acts: readonly Act[];
    },
): Promise<void> {
    for (const [at, act] of step.acts.entries()) {
        const { exact, plugin } = act;
        const row = records.get(plugin);
        const capture = step.mine(act) && step.brought(act);
        if (row && exact && (capture || at === 0)) {
            records.set(plugin, await after(context, given, row, { exact, capture }));
        }
    }
}

// invariant: a plan stops at the first step that fails, since a later one can need it and each was approved on what the
// ones before it leave. The failure names the plugins after it that no step was run for.
function stoppedAt(error: Error, acts: readonly Act[], at: number): Error {
    const begun = new Set(acts.slice(0, at + 1).map((act) => act.plugin));
    const later = new Set(acts.slice(at + 1).map((act) => act.plugin));
    const untried = [...later].filter((plugin) => !begun.has(plugin));
    const failure = held(error);
    return failure === undefined || untried.length === 0
        ? error
        : failure.adding(`not tried: ${untried.join(', ')}`);
}

// invariant: save the receipt before the next step. A lost guard stops all further reads.
export async function carry(
    context: Context,
    given: Execution,
    acts: readonly Act[],
    installs: readonly Install[] = [],
): Promise<Carried> {
    const steps: Done[] = [];
    const outputs: string[] = [];
    const records = new Map(installs.map((record) => [record.plugin, record]));
    const { machine } = given;
    const update = given.update !== undefined;
    const left = [...(given.update ?? [])];
    const foretold: Foretold = new Map();
    let failed: Error | undefined;
    let reached = 0;
    try {
        for (const [at, planned] of acts.entries()) {
            reached = at;
            const act = await checked(context, machine, planned);
            if (planned.later === undefined && brewed(act.exact?.way ?? '')) {
                await still(context, machine, [act]);
            }
            const record = records.get(act.plugin);
            const claim = update ? await claimed(context, given, record, act) : {};
            if (claim.left !== undefined) {
                left.push(claim.left);
                continue;
            }
            const { holder } = claim;
            const mine = await before(context, machine, act, { holder, record, update });
            const beside = await besideNow(context, given, records, {
                act,
                acts,
                foretold,
                update,
            });
            const done = await execute(context, given, act);
            steps.push(doneOf(act));
            outputs.push(done.output.trim());
            left.push(...(await stayed(context, machine, act)));
            await received(context, given, records, {
                acts: [act, ...acts.slice(at + 1)],
                brought: broughtBy(act, done, update),
                mine,
            });
            await renewed(context, given, records, { beside, done, exact: act.exact, holder });
        }
    } catch (error) {
        failed = stoppedAt(errorOf(error), acts, reached);
    }
    return {
        changed: { machine: machine.name(), steps },
        failed,
        left,
        outputs,
        records: [...records.values()],
        unsupervised: unsupervised(failed),
    };
}

// invariant: one exact authorization covers the refresh and all manager steps. Release it on every exit.
export async function run(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: Readonly<Record<'begun' | 'ready', () => Promise<void>>> & {
        readonly acts: readonly Act[];
        readonly records?: readonly Install[];
        readonly update?: readonly LeftCopy[];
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
            throw stoppedAt(listed.failed, acts, 0);
        }
        if (first.length > 0) {
            await ready();
        }
        await begun();
    } catch (error) {
        await rights?.end(context).catch(() => undefined);
        throw error;
    }
    const later = await carry(context, { ...given, update: plan.update }, rest, plan.records);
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
