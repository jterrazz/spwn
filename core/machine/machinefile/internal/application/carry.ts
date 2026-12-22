import { Witness, witnessed } from '../../../../engine/host/told.ts';
import {
    tooLong,
    rootUnsupervised as unsupervisedBySystem,
} from '../../../../engine/system/contract/errors.ts';
import type { Admin, Authorized } from '../../../../engine/system/contract/root.ts';
import { ranStep } from '../../../../extension/given.ts';
import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Applied, Done, Notice } from '../../contract/documents.ts';
import { rootKept, rootRefused, rootUnsupervised, stepFailed } from '../../contract/modes.ts';
import type { Root } from './gateway/root.ts';
import { errorOf, flat, noticesOf } from './planning.ts';
import type { Keyed, Planned } from './planning.ts';
import { command, rights } from './rights.ts';

// invariant: a plan with no admin step asks nothing; one with some names each, in its order, with its exact command,
// to the port of the machine, which is asked once. A plan whose port is not handed, or refuses, runs no step.
export async function authorize(
    context: Context,
    machine: Machine,
    root: Root | undefined,
    planned: readonly Planned[],
): Promise<Authorized | undefined> {
    const admin: Admin[] = [];
    for (const p of planned.filter((one) => one.step.root())) {
        if (p.step.run().length === 0) {
            throw rootRefused.of(`${p.key}: ${p.step.does()}`);
        }
        admin.push({ command: command(p.step), does: `${p.key}: ${p.step.does()}` });
    }
    if (admin.length === 0) {
        return undefined;
    }
    if (root === undefined) {
        throw rootRefused.of(machine.name());
    }
    try {
        const port = await root(context, machine);
        return await port.authorize(context, admin);
    } catch (error) {
        throw rootRefused.because(machine.name(), error);
    }
}

// value: whether a failure says what an admin step started may still run as root: its guard was killed before it ended
// it, or the step ran past its bound in a guest (`system.too-long`).
function unsupervised(error: unknown): boolean {
    for (let at: unknown = error; at !== undefined; at = held(at)?.unwrap()) {
        const code = held(at)?.mode.code;
        if (code === unsupervisedBySystem.code || code === tooLong.code) {
            return true;
        }
        if (held(at) === undefined) {
            return false;
        }
    }
    return false;
}

// value: what a carry did so far: the steps that ran, the failures said, the keys stopped and on what, the steps of a
// key that did not run, what a key left since its plan, and the failure that stopped the whole plan, if one did.
class Carrying {
    readonly done: Done[] = [];
    readonly failed: string[] = [];
    readonly left: Notice[] = [];
    readonly started = new Set<string>();
    readonly stopped = new Set<string>();
    readonly on = new Map<string, string>();
    readonly waited = new Map<string, number>();
    halted: unknown;

    waiting(key: string, waits: readonly string[]): string | undefined {
        return waits.find((one) => this.stopped.has(one));
    }

    // invariant: a step whose guard was killed stops the plan whole: nothing runs after it, and no key whose steps did
    // not all run is recorded, so every key is held as stopped.
    halt(error: unknown, keys: readonly Keyed[]): void {
        this.halted = error;
        for (const k of keys) {
            this.stopped.add(k.key);
        }
    }

    notices(keys: readonly Keyed[]): Pick<Applied, 'notices'> {
        const notices = [...(noticesOf(keys).notices ?? []), ...this.left];
        return notices.length === 0 ? {} : { notices };
    }

    // invariant: a refusal is all a person reads, so it repeats what the keys that started a step said of copies (`copies`).
    told(keys: readonly Keyed[], copies: ReadonlySet<string>): string {
        let said = this.failed.join('; ');
        const waited = new Map(this.waited);
        for (const { key } of flat(keys)) {
            const count = waited.get(key) ?? 0;
            if (count === 0) {
                continue;
            }
            const on = this.on.get(key);
            said +=
                on === undefined
                    ? `; ${key}: ${String(count)} step(s) after it not run`
                    : `; ${key}: ${String(count)} step(s) not run, waiting on ${on}`;
            waited.delete(key);
        }
        const replaced = (noticesOf(keys).notices ?? []).filter(
            (one) => this.started.has(one.key) && copies.has(one.says),
        );
        said += [...replaced, ...this.left].map((one) => `; ${one.says}`).join('');
        return this.done.length > 0
            ? `${said}; ${String(this.done.length)} other step(s) ran`
            : said;
    }
}

async function ranOf(
    context: Context,
    machine: Machine,
    authorized: Authorized | undefined,
    p: Planned,
): Promise<Ran> {
    if (!p.step.root()) {
        return await ranStep(context, machine, p.step);
    }
    if (authorized === undefined) {
        throw rootRefused.of(`${p.key}: ${p.step.does()}`);
    }
    const ran = await authorized.run(context, command(p.step));
    return { exit: ran.exit, output: ran.output };
}

type Given = {
    readonly authorized: Authorized | undefined;
    readonly carrying: Carrying;
    readonly keys: readonly Keyed[];
    readonly machine: Machine;
    readonly waits: (key: string) => readonly string[];
};

async function carried(context: Context, given: Given, k: Keyed): Promise<void> {
    const { authorized, carrying } = given;
    const count = k.steps.length + k.removes.length;
    const own = k.carry;
    // invariant: an authorized carry verifies the whole key even when the last retry ran every command.
    if (own === undefined) {
        return;
    }
    const on = carrying.waiting(k.key, given.waits(k.key));
    if (on !== undefined) {
        carrying.stopped.add(k.key);
        carrying.on.set(k.key, on);
        carrying.waited.set(k.key, count);
        return;
    }
    const witness = new Witness(() => carrying.started.add(k.key));
    const [did, error, left = []] = await own(witnessed(context, witness), rights(authorized, k));
    carrying.done.push(
        ...did.map((one) => ({ key: k.key, does: one.does, output: one.output.trim() })),
    );
    carrying.left.push(...left.map((says) => ({ key: k.key, says })));
    if (error === undefined) {
        return;
    }
    if (unsupervised(error)) {
        carrying.halt(error, given.keys);
        return;
    }
    carrying.failed.push(`${k.key}: ${error.message}`);
    carrying.stopped.add(k.key);
    if (count - did.length - 1 > 0) {
        carrying.waited.set(k.key, count - did.length - 1);
    }
}

async function stepped(context: Context, given: Given, p: Planned): Promise<void> {
    const { carrying } = given;
    const on = carrying.stopped.has(p.key)
        ? undefined
        : carrying.waiting(p.key, given.waits(p.key));
    if (on !== undefined) {
        carrying.stopped.add(p.key);
        carrying.on.set(p.key, on);
    }
    if (carrying.stopped.has(p.key)) {
        carrying.waited.set(p.key, (carrying.waited.get(p.key) ?? 0) + 1);
        return;
    }
    let ran: Ran;
    carrying.started.add(p.key);
    try {
        ran = await ranOf(context, given.machine, given.authorized, p);
    } catch (error) {
        if (unsupervised(error)) {
            carrying.halt(error, given.keys);
            return;
        }
        carrying.failed.push(`${p.key}: ${p.step.does()}: ${errorOf(error).message}`);
        carrying.stopped.add(p.key);
        return;
    }
    if (ran.exit !== 0) {
        carrying.failed.push(`${p.key}: ${p.step.does()} (exit ${String(ran.exit)})`);
        carrying.stopped.add(p.key);
        return;
    }
    carrying.done.push({ key: p.key, does: p.step.does(), output: ran.output.trim() });
    const says = given.keys.find((k) => k.key === p.key)?.left?.(ran.output);
    if (says !== undefined) {
        carrying.left.push({ key: p.key, says });
    }
}

// invariant: the steps of the keys run in their order, each through the handle or, an admin step, through the one
// authorization asked before the first; a step that does not succeed stops the steps of its key after it and of every
// key that waits on it, and the rest run; a step whose guard was killed stops them all. Asked to keep, the record of
// what was applied is written for the keys whose steps all ran, and a record that cannot be kept is said only when no
// guard was killed, which is the graver answer and is never hidden by it.
async function ranAll(
    context: Context,
    given: Given,
    keep: ((stopped: ReadonlySet<string>) => Promise<void>) | undefined,
    head: { readonly copies: ReadonlySet<string>; readonly digest: string; readonly file: string },
): Promise<Applied> {
    const { carrying, keys, machine } = given;
    for (const k of keys) {
        if (carrying.halted !== undefined) {
            break;
        }
        if (k.carry !== undefined) {
            await carried(context, given, k);
            continue;
        }
        for (const p of flat([k])) {
            if (carrying.halted === undefined) {
                await stepped(context, given, p);
            }
        }
    }
    if (keep !== undefined) {
        try {
            await keep(carrying.stopped);
        } catch (error) {
            if (carrying.halted === undefined) {
                throw stepFailed.because('the record of what was applied', error);
            }
        }
    }
    if (carrying.halted !== undefined) {
        throw rootUnsupervised.because(machine.name(), carrying.halted);
    }
    if (carrying.failed.length > 0) {
        throw stepFailed.of(carrying.told(keys, head.copies));
    }
    return {
        machine: machine.name(),
        file: head.file,
        steps: carrying.done,
        digest: head.digest,
        ...carrying.notices(keys),
    };
}

// invariant: a plan's admin steps are authorized once, before its first step, and the rights are given back when it
// ends, however it ends: a plan that ran whole and could not give them back is `machinefile.root-kept`.
export async function carry(
    context: Context,
    given: {
        readonly copies: ReadonlySet<string>;
        readonly digest: string;
        readonly file: string;
        readonly keep: ((stopped: ReadonlySet<string>) => Promise<void>) | undefined;
        readonly keys: readonly Keyed[];
        readonly machine: Machine;
        readonly root: Root | undefined;
        readonly waits: (key: string) => readonly string[];
    },
): Promise<Applied> {
    const { keys, machine } = given;
    const authorized = await authorize(context, machine, given.root, flat(keys));
    let applied: Applied;
    try {
        applied = await ranAll(
            context,
            { authorized, carrying: new Carrying(), keys, machine, waits: given.waits },
            given.keep,
            given,
        );
    } catch (error) {
        await authorized?.end(context).catch(() => undefined);
        throw error;
    }
    try {
        await authorized?.end(context);
    } catch (error) {
        throw rootKept.because(machine.name(), error);
    }
    return applied;
}
