import type { View } from '../ui/view.ts';
import { blocks, isPage } from './blocks.ts';
import { keyed } from './devices.ts';
import { drawn } from './document.ts';
import { chosen, stood } from './extensions.ts';
import { covered, previewed } from './foreseen.ts';
import { foretold, isForetold } from './foretold.ts';
import { deleted } from './images.ts';
import { shown } from './journal.ts';
import { applied, plan, validated } from './machinefile.ts';
import { fleet, machine, makerOf } from './machines.ts';
import { dumped } from './memory.ts';
import { noticed } from './notices.ts';
import { imported } from './plugins.ts';
import { isDocument } from './read.ts';
import { listed } from './rules.ts';
import { freed, stored } from './storage.ts';

// value: what a person reads of a guest not proved to be the one Spwn made; of a proved one nothing is said.
const guests: Readonly<Record<string, string>> = {
    other: 'another one, not the one Spwn made',
    unproved: 'Spwn cannot prove it made it',
    unread: 'Spwn could not check that it made it',
};

function unmarked(document: unknown): unknown {
    if (typeof document !== 'object' || document === null) {
        return document;
    }
    const proof = 'proof' in document ? document.proof : undefined;
    const guest = typeof proof === 'string' ? guests[proof] : undefined;
    // value: said right after its state, before the tables.
    return Object.fromEntries(
        Object.entries(document)
            .filter(([key]) => !['doubt', 'proof', 'seen'].includes(key))
            .map(([key, one]): [string, unknown] =>
                key === 'maker' ? ['made by', makerOf(document)] : [key, one],
            )
            .flatMap(([key, one]) =>
                key === 'state' && guest !== undefined
                    ? [
                          [key, one],
                          ['guest', guest],
                      ]
                    : [[key, one]],
            ),
    );
}

// value: the presenter of each call of the core whose document is no page and is drawn otherwise than as it is, by the
// name of the call; a page is drawn by `blocks.ts`, and any other document by `document.ts`.
const presenters: Readonly<Record<string, (document: unknown, program: string) => View>> = {
    'devices.key': keyed,
    'engine.notices': noticed,
    'extensions.off': chosen('off'),
    'extensions.on': chosen('on'),
    'extensions.state': stood,
    'extensions.unset': chosen('unset'),
    'images.delete': deleted,
    'journal.show': shown,
    'machinefile.apply': applied,
    'machinefile.covered': covered,
    'machinefile.plan': plan,
    'machinefile.preview': previewed,
    'machinefile.update': applied,
    'machinefile.validate': validated,
    'machines.create': machine,
    'machines.edit': machine,
    'machines.list': fleet,
    'machines.restart': machine,
    'machines.show': (document) => drawn(unmarked(document)),
    'machines.start': machine,
    'machines.stop': machine,
    'machines.watch': fleet,
    'memory.dump': dumped,
    'plugins.import': imported,
    'rules.list': listed,
    'storage.free': freed,
    'storage.show': stored,
};

// value: the keys of a call's document its text says in short, each with why: what a manager ran and wrote is the
// machinery of a step, which a person reads by what the step does and its last line; a size in megabytes is said in
// gigabytes to a tenth, as the Storage page says it; what turning an extension off would do is said of one asked alone;
// what decides each machine of a wide choice is said in its sentence; why a folder was not sized in words, never its
// code; whose a fetched image is, and the guest of a machine, in words; the mark of a machine as it was shown, which a window sends back and
// no person types. `--json` carries each whole.
const summarised: Readonly<Record<string, readonly string[]>> = {
    'extensions.off': ['from'],
    'extensions.on': ['from'],
    'extensions.state': ['choices', 'off'],
    'extensions.unset': ['from'],
    'images.delete': ['size'],
    'machinefile.apply': ['output'],
    'machinefile.covered': ['run'],
    'machinefile.plan': ['run'],
    'machinefile.preview': ['run'],
    'machinefile.update': ['output'],
    'machines.show': ['doubt', 'maker', 'proof', 'seen'],
    'storage.free': ['free'],
    'storage.show': ['free', 'frees', 'images', 'ours', 'size', 'used', 'why'],
};

// value: the calls a presenter of this table draws, in no order.
export function calls(): readonly string[] {
    return Object.keys(presenters);
}

// value: the keys of a call's document its text says in short, none for a call that says every one.
export function shortened(call: string): readonly string[] {
    return summarised[call] ?? [];
}

// invariant: a document of blocks is drawn by the one generic presenter, whoever answered it, a brick or an extension;
// a plan is drawn as a plan before the presenter of its call is looked up, its steps then what it writes; a document of
// a call of the table is drawn by its presenter; any other document as it is, key by key, so the text of a
// command never prints the JSON of `--json`. No document at all is not drawn here. A command the presenter writes
// itself is named by the program a person runs.
export function present(call: string, document: unknown, program = 'spwn'): undefined | View {
    if (isPage(document)) {
        return blocks(document);
    }
    if (!isDocument(document)) {
        return undefined;
    }
    if (isForetold(document)) {
        return drawn(foretold(document));
    }
    return (presenters[call] ?? drawn)(document, program);
}
