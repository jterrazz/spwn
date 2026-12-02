import type { Call, KernelCase, KernelSystem } from '@spwn/specs/systems/kernel';
import { answerFor, isRecord, matches } from '@spwn/specs/systems/kernel';
import { join } from 'node:path';

import { child, isChild, isDialled, isListener, verbs } from './calls.ts';
import type { Grounded, Run } from './calls.ts';

// invariant: this runner holds a case to any kernel it is handed and reaches no real one: the real kernel's runner is
// `real.ts`, so a run on the emulated kernel loads nothing of the system brick's real adapter, its door's file above all.

// value: the system this process runs on, as a case says it.
export const hostSystem: KernelSystem = process.platform === 'darwin' ? 'darwin' : 'linux';

function said(told: unknown): string {
    return JSON.stringify(told, (_key, value: unknown) =>
        typeof value === 'bigint' ? String(value) : value,
    );
}

async function called(run: Run, call: Call, at: number): Promise<string | undefined> {
    const verb = verbs[call.verb];
    if (verb === undefined) {
        return `${call.verb}: no verb of the kernel`;
    }
    const told = await verb(run, call);
    if (call.as !== undefined && isRecord(told) && 'value' in told) {
        run.kept.set(call.as, told.value);
    }
    const answered =
        isRecord(told) && typeof told.errno === 'number'
            ? { errno: run.kernel.named(told.errno) }
            : told;
    const expected = answerFor(call.answer, run.system);
    const right =
        expected === undefined ||
        matches(answered, expected, run.words, (name) => child(run, name).pid);
    return right
        ? undefined
        : `call ${String(at + 1)}, ${call.verb}: the kernel answered ${said(answered)}, the case says ${said(expected)}`;
}

async function ended(run: Run): Promise<void> {
    for (const kept of run.kept.values()) {
        if (isListener(kept)) {
            kept.stop();
        } else if (isDialled(kept)) {
            kept.end();
        }
    }
    await Promise.all(
        [...run.kept.values()]
            .filter(isChild)
            .map(async (kept) => await run.kernel.kill(kept.pid, 'SIGKILL')),
    );
}

async function holds(run: Run, path: string): Promise<string> {
    const opened = await run.kernel.boot.openFile(join(run.root, path));
    if ('errno' in opened) {
        return `errno ${run.kernel.named(opened.errno)}`;
    }
    const read = await run.kernel.boot.read(opened.value, 65_536);
    await run.kernel.boot.close(opened.value);
    return 'errno' in read
        ? `errno ${run.kernel.named(read.errno)}`
        : Buffer.from(read.value).toString('utf8');
}

async function listedAt(run: Run, path: string): Promise<unknown> {
    const names = await run.kernel.boot.readdir(path === '.' ? run.root : join(run.root, path));
    return 'value' in names ? names.value.toSorted() : { errno: run.kernel.named(names.errno) };
}

// invariant: on the emulated kernel the branches a case's calls went through are exactly the ones it names for the
// system, so a case proves which branch answers it, and an answer moved to another branch fails it.
function branchesWrong(run: Run, laid: KernelCase, from: number): string | undefined {
    if (run.taken === undefined) {
        return undefined;
    }
    const went = [...new Set(run.taken().slice(from))].toSorted();
    const listed = laid.branches?.[run.system];
    const named = listed === undefined ? [] : [...new Set(listed)].toSorted();
    return said(went) === said(named)
        ? undefined
        : `the calls went through ${said(went)}, the case names ${said(named)}`;
}

// value: what a case's calls and its tree after them disagree with, the first first; none when the kernel answered as
// the case says.
async function ran(run: Run, laid: KernelCase): Promise<readonly string[]> {
    const found: string[] = [];
    const from = run.taken?.().length ?? 0;
    for (const [at, call] of laid.calls.entries()) {
        const wrong = await called(run, call, at);
        if (wrong !== undefined) {
            found.push(wrong);
        }
    }
    const branched = branchesWrong(run, laid, from);
    if (branched !== undefined) {
        found.push(branched);
    }
    const folders = { ...(laid.after === undefined ? {} : { '.': laid.after }), ...laid.folders };
    for (const [path, names] of Object.entries(folders)) {
        const listing = await listedAt(run, path);
        if (!matches(listing, names, run.words, () => -1)) {
            found.push(`${path} holds ${said(listing)}, the case says ${said(names)}`);
        }
    }
    for (const [path, expected] of Object.entries(laid.texts)) {
        const actual = await holds(run, path);
        if (actual !== expected) {
            found.push(`${path} holds ${said(actual)}, the case says ${said(expected)}`);
        }
    }
    return found;
}

// value: a case run on a kernel already grounded: every disagreement, the first first.
export async function runOn(grounded: Grounded, laid: KernelCase): Promise<readonly string[]> {
    const run: Run = { ...grounded, kept: new Map() };
    try {
        return await ran(run, laid);
    } finally {
        await ended(run);
    }
}
