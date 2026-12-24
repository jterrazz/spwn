import type { Context, Machine } from '@spwn/core/extension';

import { file, folder, labelled, own, program } from '../domain/automations.ts';
import type { Job } from '../domain/automations.ts';

// value: what a reach answers, or nothing when it is refused.
async function unless<T>(reach: () => Promise<T>): Promise<T | undefined> {
    try {
        return await reach();
    } catch {
        return undefined;
    }
}

// value: the labels of the jobs whose program is not installed. Their files are asked together, then the programs those
// name, so a Mac of hundreds of jobs is judged in a few commands and never in two for each job.
export async function gone(
    context: Context,
    machine: Machine,
    jobs: readonly Job[],
): Promise<ReadonlySet<string>> {
    const named = new Map<string, string>();
    for (const { label } of jobs) {
        const name = own(label) ? undefined : fileName(label);
        if (name !== undefined) {
            named.set(label, name);
        }
    }
    if (named.size === 0) {
        return new Set();
    }
    const held = await unless(
        async () => await machine.readEach(context, folder, [...named.values()]),
    );
    const runs = new Map<string, string>();
    for (const [label, name] of named) {
        const plist = new TextDecoder().decode(held?.get(name) ?? new Uint8Array());
        const path = program(plist);
        if (labelled(plist) === label && path.startsWith('/')) {
            runs.set(label, path);
        }
    }
    if (runs.size === 0) {
        return new Set();
    }
    const there = await unless(
        async () => await machine.installedEach(context, [...new Set(runs.values())]),
    );
    return new Set(
        [...runs].flatMap(([label, path]) => (there?.get(path) === false ? [label] : [])),
    );
}

// value: the name of a job's file, none for a label no file can carry.
function fileName(label: string): string | undefined {
    try {
        return file(label);
    } catch {
        return undefined;
    }
}
