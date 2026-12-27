import {
    ask,
    asks,
    badge,
    document,
    named,
    plain,
    pressed,
    strict,
    table,
    text,
    warn,
} from '@spwn/core/extension';
import type { Badge, Cell, Document } from '@spwn/core/extension';

import { automations as listed, remove } from '../../contract/automations.ts';

// value: what each group says of a job, and whether a person may remove it from here.
const groups: ReadonlyMap<string, { readonly badge: Badge; readonly removable: boolean }> = new Map(
    [
        ['failing', { badge: badge({ text: 'Failing', tone: warn }), removable: true }],
        ['orphan', { badge: badge({ text: 'Orphan', tone: warn }), removable: true }],
        ['spwn', { badge: badge({ text: "Spwn's own", tone: plain }), removable: false }],
        ['known', { badge: badge({ text: 'Known app', tone: plain }), removable: true }],
        ['unknown', { badge: badge({ text: 'Unknown', tone: plain }), removable: true }],
    ],
);

// invariant: the presenter is pure: it folds what `automations.list` answered into one table of the machine's jobs,
// in the order it answered them, and says the groups it folded beside it; a job of a group no row says is refused,
// Spwn's own is never offered for removal, and a removal is made on its job, the label its target, on the machine it
// names, and asks the label typed again.
export function automations(answer: string): Document {
    const read = strict(answer, listed);
    const rows = read.automations.map((job): readonly Cell[] => {
        const group = groups.get(job.group);
        if (group === undefined) {
            throw new Error(
                `the job ${job.label} is in the group ${JSON.stringify(job.group)}, which no row says`,
            );
        }
        const runs = text({
            quiet: true,
            text: job.pid > 0 ? `runs as ${String(job.pid)}` : 'waits',
        });
        const act: Cell = group.removable
            ? pressed({
                  action: ask({
                      arguments: { machine: read.machine },
                      asks: asks({ input: 'label', kind: 'name' }),
                      call: remove.name,
                      label: 'Remove',
                      target: job.label,
                      weight: 'danger',
                  }),
              })
            : text({ quiet: true, text: '' });
        return [
            named({ label: job.label, mark: 'layers' }),
            text({ quiet: true, text: job.app }),
            runs,
            text({ quiet: true, text: String(job.exit) }),
            group.badge,
            act,
        ];
    });
    const folded = read.folded.map((group) => `${String(group.jobs)} ${group.group}`);
    const aside = `${String(rows.length)} on ${read.machine}${folded.length > 0 ? ` · folded: ${folded.join(', ')}` : ''}`;
    return document({
        blocks: [
            table({
                aside: text({ quiet: true, text: aside }),
                columns: ['Label', 'App', 'Now', 'Last exit', 'Group', ''],
                none: 'Nothing that needs you runs by itself on this machine.',
                rows,
                title: 'Automations',
            }),
        ],
        says: 'What runs by itself on a machine, with no window',
    });
}
