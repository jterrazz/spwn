import type { View } from '../ui/view.ts';
import { blocks, isPage } from './blocks.ts';
import { keyed } from './devices.ts';
import { shown } from './journal.ts';
import { applied, plan } from './machinefile.ts';
import { fleet, machine } from './machines.ts';
import { noticed } from './notices.ts';
import { imported } from './plugins.ts';
import { isDocument } from './read.ts';

// value: the presenter of each call of the core whose document is no page, by the name of the call. A call of the core
// that is in neither this table nor `pending.txt` is refused by the rules; a page is drawn by `blocks.ts`.
const presenters: Readonly<Record<string, (document: unknown) => View>> = {
    'devices.key': keyed,
    'engine.notices': noticed,
    'journal.show': shown,
    'machinefile.apply': applied,
    'machinefile.plan': plan,
    'machines.create': machine,
    'machines.edit': machine,
    'machines.list': fleet,
    'machines.restart': machine,
    'machines.start': machine,
    'machines.stop': machine,
    'plugins.import': imported,
};

// value: the calls a presenter of this table draws, in no order.
export function calls(): readonly string[] {
    return Object.keys(presenters);
}

// invariant: a document of blocks is drawn by the one generic presenter, whoever answered it, a brick or an extension;
// any other document is drawn by the presenter of its call, and one with none, or no document at all, is not drawn
// here.
export function present(call: string, document: unknown): undefined | View {
    if (isPage(document)) {
        return blocks(document);
    }
    const presenter = presenters[call];
    return presenter === undefined || !isDocument(document) ? undefined : presenter(document);
}
