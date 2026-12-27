import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inWorld } from './store.ts';
import type { System } from './world.adapter.ts';

const context = background();

// value: a machine of the world beside the store, with the plugins given and what it already holds.
export function holding(
    os: System,
    beside: Readonly<Record<string, string>>,
    holds: readonly string[] = [],
): ReturnType<typeof inWorld> {
    const made = inWorld(os, { beside: new Map(Object.entries(beside)), store: true });
    for (const one of holds) {
        made.held.add(one);
    }
    return made;
}

// value: what the key `plugins` of a Machinefile plans on the machine, the file's documents given: each step's words,
// or the refusal.
export async function plannedByKey(
    machine: ReturnType<typeof inWorld>,
    documents: Readonly<Record<string, string>>,
): Promise<readonly string[] | string> {
    const found = (machine.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = withDocuments(context, new Map(Object.entries(documents)), new Map());
    try {
        const prepared: Prepared | undefined = await found?.prepare?.(
            filed,
            machine,
            documents.plugins ?? '["@fleet/tool"]',
            [],
        );
        return (prepared?.steps ?? []).map((step) => step.does());
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}
