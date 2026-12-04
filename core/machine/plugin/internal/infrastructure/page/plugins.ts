import { strict } from '../../../../../extension/strict.ts';
import { table } from '../../../../../kernel/page/blocks.ts';
import { ask, asks } from '../../../../../kernel/page/button.ts';
import { named, pressed, text } from '../../../../../kernel/page/cells.ts';
import { document } from '../../../../../kernel/page/document.ts';
import type { Document } from '../../../../../kernel/page/document.ts';
import { carries } from '../../../contract/documents.ts';
import { installOf, remove, update } from '../../../contract/plugins.ts';

// invariant: the presenter is pure: it folds what `plugins.list` answered into one table of what the machine carries,
// in the order it answered, each row offering its update and its removal, made on the plugin; the page offers the
// install of a plugin by the name typed in its sheet. Each act is the engine's, with the plan it shows and the yes it
// asks before anything runs (amendment 139); the page asks nothing itself (QA-REAL part 3, R6).
export function plugins(answer: string): Document {
    const read = strict(answer, carries);
    const on = { machine: read.machine };
    return document({
        actions: [
            ask({
                arguments: on,
                asks: asks({ input: 'plugin', kind: 'name' }),
                call: installOf.name,
                label: 'Install a plugin',
                weight: 'primary',
            }),
        ],
        blocks: [
            table({
                columns: ['Plugin', 'Way', '', ''],
                none: 'This machine carries no plugin yet.',
                rows: read.plugins.map((carried) => [
                    named({ label: carried.plugin, mark: 'plugin' }),
                    text({ quiet: true, text: carried.way }),
                    pressed({
                        action: ask({
                            arguments: on,
                            asks: asks(),
                            call: update.name,
                            label: 'Update',
                            target: carried.plugin,
                            weight: 'plain',
                        }),
                    }),
                    pressed({
                        action: ask({
                            arguments: on,
                            asks: asks({ kind: 'yes' }),
                            call: remove.name,
                            label: 'Remove',
                            target: carried.plugin,
                            weight: 'danger',
                        }),
                    }),
                ]),
                title: 'Plugins',
            }),
        ],
        says: `What ${read.machine} carries`,
    });
}
