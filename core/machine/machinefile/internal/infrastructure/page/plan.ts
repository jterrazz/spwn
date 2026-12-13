import { asksYes, plain, warn } from '../../../../../extension/page.ts';
import type { Document } from '../../../../../extension/page.ts';
import { strict } from '../../../../../extension/strict.ts';
import { table } from '../../../../../kernel/page/blocks.ts';
import { ask, asks } from '../../../../../kernel/page/button.ts';
import { badge, text } from '../../../../../kernel/page/cells.ts';
import { document } from '../../../../../kernel/page/document.ts';
import { fact, facts } from '../../../../../kernel/page/facts.ts';
import { plan as planDocument } from '../../../contract/documents.ts';
import { apply } from '../../../contract/machinefile.ts';

function counted(steps: number): string {
    return steps === 1 ? '1 step' : `${String(steps)} steps`;
}

// invariant: the presenter is pure: it folds what `machinefile.plan` answered into the page of a machine's
// Machinefile, and says nothing the answer did not give: the file, the digest of the plan, and each step in its order,
// by its key, what it does and what it runs, an admin step marked, then what the plan leaves undone and why, by its
// key, when it says any. Its head offers Apply on a plan that holds a step:
// made on the machine the plan is of, it hands back the digest of this very plan as `seen` and asks a yes, so the
// engine runs that plan or nothing, and refuses it once the plan is no longer the one shown.
export function plan(answer: string): Document {
    const read = strict(answer, planDocument);
    const rows = read.steps.map((step) => [
        text({ text: step.key }),
        text({ text: step.does }),
        text({ quiet: true, text: step.run }),
        step.root === true
            ? badge({ text: 'Admin', tone: warn })
            : badge({ text: 'User', tone: plain }),
    ]);
    const notes = (read.notes ?? []).map((note) => [
        text({ text: note.key }),
        text({ text: note.says }),
    ]);
    const file = text({ text: read.file });
    const digest = text({ text: read.digest });
    return document({
        actions:
            read.steps.length === 0
                ? undefined
                : [
                      ask({
                          arguments: { seen: read.digest },
                          asks: asks({ kind: asksYes }),
                          call: apply.name,
                          label: 'Apply',
                          target: read.machine,
                          weight: 'primary',
                      }),
                  ],
        blocks: [
            facts({
                facts: [
                    fact({ label: 'File', value: file }),
                    fact({ label: 'Digest', value: digest }),
                ],
                title: 'Plan',
            }),
            table({
                columns: ['Key', 'Does', 'Runs', 'As'],
                none: `Nothing to do: ${read.machine} is what ${read.file} declares.`,
                rows,
                title: 'Steps',
            }),
            ...(notes.length === 0
                ? []
                : [table({ columns: ['Key', 'Says'], rows: notes, title: 'Left undone' })]),
        ],
        says: `${read.file} · ${counted(read.steps.length)}`,
    });
}
