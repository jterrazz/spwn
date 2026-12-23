import { ask, asks, document, named, pressed, table, text } from '../../../../../extension/page.ts';
import type { Document } from '../../../../../extension/page.ts';
import { strict } from '../../../../../extension/strict.ts';
import type { Apart } from '../../../contract/apart.ts';
import { carries } from '../../../contract/documents.ts';
import { installOf, remove, update } from '../../../contract/plugins.ts';

// value: the apps Spwn installs and neither updates nor removes, each with what a person does instead.
function besides(apps: readonly Apart[]) {
    return table({
        columns: ['App', 'Version', 'From', 'To update it', 'To remove it'],
        none: '',
        rows: apps.map((app) => [
            named({ label: app.name, mark: 'plugin' }),
            text({ quiet: true, text: app.version ?? 'not known' }),
            text({ quiet: true, text: app.from }),
            text({ text: app.update }),
            text({ text: app.remove }),
        ]),
        title: 'Apps you update and remove yourself',
    });
}

// invariant: the presenter is pure: it folds what `plugins.list` answered into one table of what the machine carries,
// in the order it answered, each row offering its update and its removal, the plugin the call's named target and its
// name typed again, which the engine holds against it (amendment 150 (b)); the page
// offers the install of a plugin by the name typed in its sheet and typed again, its plan shown between, which the
// engine holds against the plugin named before anything runs (amendments 143 (b), 146).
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
                            asks: asks({ input: 'plugin', kind: 'name' }),
                            call: update.name,
                            label: 'Update',
                            target: carried.plugin,
                            weight: 'plain',
                        }),
                    }),
                    pressed({
                        action: ask({
                            arguments: on,
                            asks: asks({ input: 'plugin', kind: 'name' }),
                            call: remove.name,
                            label: 'Remove',
                            target: carried.plugin,
                            weight: 'danger',
                        }),
                    }),
                ]),
                title: 'Plugins',
            }),
            ...(read.apps === undefined ? [] : [besides(read.apps)]),
        ],
        says: `What ${read.machine} carries`,
    });
}
