import { createHash } from 'node:crypto';

import type { Machine } from '../../../../extension/machine.ts';
import { marked } from '../../../../kernel/confirmation/known.ts';
import { ending } from '../../../../kernel/secret/value.ts';
import type { Install } from '../../contract/documents.ts';
import { planChanged, planUnread } from '../../contract/modes.ts';
import { scriptOf } from '../domain/handed.ts';
import type { Act, Planned } from './planning.ts';
import { doneOf } from './running.ts';

// value: a script a plan fetched: its plugin, and the sum of the bytes its step runs.
export type Script = { readonly plugin: string; readonly sum: string };

export function scriptsOf(
    acts: readonly Pick<Act, 'fetched' | 'plugin' | 'step'>[],
): readonly Script[] {
    return acts
        .filter((act) => act.fetched)
        .map(({ plugin, step }) => ({
            plugin,
            sum: createHash('sha256').update(scriptOf(step)).digest('hex'),
        }));
}

// invariant: the digest names one plan: the first 8 bytes of the SHA-256 of the machine and every step in its order,
// each as an answer says it and with the command it runs as a list of words, written as JSON, as the digest of a
// Machinefile's plan does. So two plans that differ in any word a person reads, in a byte of a script, or in a copy a
// step carries the identity of, never share it. The input of a step is bound by its mark (`Machine.mark`), so a plan whose
// hidden address changed is another and its digest helps nobody guess that address; an engine started again reads such
// a plan again.
export function digestOf(
    machine: Pick<Machine, 'mark' | 'name'>,
    acts: readonly Pick<Act, 'plugin' | 'step'>[],
): string {
    const steps = acts.map((act) => {
        const input = act.step.input();
        return [doneOf(act), act.step.run(), ...(input === undefined ? [] : [machine.mark(input)])];
    });
    return createHash('sha256')
        .update(JSON.stringify([machine.name(), steps]))
        .digest('hex')
        .slice(0, 16);
}

// value: the digest of a removal that runs a script, said beside its plan, which `--seen` hands back; nothing for one that
// runs none.
export function boundOf(
    machine: Pick<Machine, 'mark' | 'name'>,
    { acts, records }: Pick<Planned, 'acts' | 'records'>,
): readonly string[] {
    return records.some((one) => one.removal !== undefined)
        ? [
              `this plan is ${digestOf(machine, acts)}. A removal given this digest by \`--seen\` runs these steps or refuses`,
          ]
        : [];
}

// invariant: the mark of an update holds what a person read of it: its steps, which name each version it brings, the
// version each of its plugins is at, which no step says, and what it says beside. Any of them moved is another update.
export function updateOf(
    machine: Pick<Machine, 'mark' | 'name'>,
    {
        acts,
        here,
        says,
    }: {
        readonly acts: readonly Pick<Act, 'plugin' | 'step'>[];
        readonly here: readonly Install[];
        readonly says: readonly string[];
    },
): string {
    const from = here
        .filter((record) => acts.some((act) => act.plugin === record.plugin))
        .map(({ plugin, versions = [] }) => [
            plugin,
            ...versions.map(({ name, version }) => `${name} ${version}`),
        ]);
    return marked([digestOf(machine, acts), JSON.stringify(from), ...says]);
}

// invariant: an install handed the digest of a plan runs that plan or nothing: a digest that no longer names the plan
// it reads now is refused before root is asked and before any step runs (plan amendments 108 (c), 139 (Q2), 150 (a)).
// One handed none carries the plan it reads, as the command line's install does.
export function seenOf(
    seen: null | string,
    machine: Pick<Machine, 'mark' | 'name'>,
    acts: readonly Pick<Act, 'plugin' | 'step'>[],
): void {
    if (seen !== null && seen !== digestOf(machine, acts)) {
        const again = ending(acts.map(({ step }) => step.input()));
        throw (again ? planUnread : planChanged).of(seen);
    }
}
