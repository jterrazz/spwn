import { Witness, witnessed } from '../../../../engine/host/told.ts';
import type { Authorized } from '../../../../engine/system/contract/root.ts';
import { underPlan } from '../../../../extension/filed.ts';
import { aside, ranStep } from '../../../../extension/given.ts';
import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { exitSaid } from '../../../../kernel/secret/said.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import type { Applied, Done, Notice } from '../../contract/documents.ts';
import { rootKept, rootRefused, rootUnsupervised, stepFailed } from '../../contract/modes.ts';
import { authorize, unsupervised } from './authorizing.ts';
import type { Root } from './gateway/root.ts';
import { errorOf, flat, noticesOf } from './planning.ts';
import type { Keyed, Planned } from './planning.ts';
import { command, rights } from './rights.ts';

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
        const all = [...(noticesOf(keys).notices ?? []), ...this.left];
        // invariant: a key may say in its answer what its plan already said, and a person reads it once.
        const notices = all.filter(
            ({ says }, at) => all.findIndex((one) => one.says === says) === at,
        );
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
    const ran = await aside(
        context,
        machine,
        async (inside) => await authorized.run(inside, command(p.step)),
    );
    return {
        exit: ran.exit,
        output: ran.output,
        ...(ran.errors ? { errors: ran.errors } : {}),
    };
}

type Given = {
    readonly authorized: Authorized | undefined;
    readonly carrying: Carrying;
    readonly digest: string;
    readonly keys: readonly Keyed[];
    readonly machine: Machine;
    readonly waits: (key: string) => readonly string[];
};

async function carried(context: Context, given: Given, k: Keyed): Promise<void> {
    const { authorized, carrying, machine } = given;
    const count = k.steps.length + k.removes.length;
    const own = k.carry;
    // invariant: an authorized carry verifies the whole key even when the last retry ran every command.
    if (own === undefined) {
        return;
    }
    // invariant: what is carried last waits on every key: one that stopped stops it.
    const [stopped] = k.last === true ? carrying.stopped : [];
    const on = carrying.waiting(k.key, given.waits(k.key)) ?? stopped;
    if (on !== undefined) {
        carrying.stopped.add(k.key);
        carrying.on.set(k.key, on);
        carrying.waited.set(k.key, count);
        return;
    }
    const witness = new Witness(() => carrying.started.add(k.key));
    const [did, error, left = []] = await own(
        witnessed(underPlan(context, given.digest), witness),
        rights(authorized, k, machine),
    );
    carrying.done.push(
        ...did.map((one) => ({ key: k.key, does: one.does, output: kept(one.output.trim()) })),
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
        carrying.failed.push(`${p.key}: ${p.step.does()} ${exitSaid(ran, p.step.run())}`);
        carrying.stopped.add(p.key);
        return;
    }
    carrying.done.push({ key: p.key, does: p.step.does(), output: kept(ran.output.trim()) });
}

// invariant: the steps of the keys run in their order, the keys carried last after the others, each through the handle or, an admin step, through the one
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
    for (const k of [
        ...keys.filter((one) => one.last !== true),
        ...keys.filter((one) => one.last === true),
    ]) {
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
        throw stepFailed.of(`${machine.name()}: ${carrying.told(keys, head.copies)}`);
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
            {
                authorized,
                carrying: new Carrying(),
                digest: given.digest,
                keys,
                machine,
                waits: given.waits,
            },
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
