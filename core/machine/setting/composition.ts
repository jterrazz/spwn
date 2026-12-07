import type { Files } from '../../engine/system/contract/files.ts';
import { defineCall } from '../../extension/bind.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import { defineKey } from '../../extension/key.ts';
import { wire } from '../../kernel/schema/schema.ts';
import type { Effect } from '../../plugin/plugin.ts';
import { get, set, unset } from './contract/settings.ts';
import type { Homes, Plugins, Shelf, Values } from './internal/application/gateway/contract.ts';
import { named, prepare } from './internal/application/key.ts';
import { Settings } from './internal/application/settings.ts';
import { lead as led, take } from './internal/domain/block.ts';
import { Store } from './internal/infrastructure/files/store.ts';
import { Library } from './internal/infrastructure/library/library.ts';

export type { Homes, Plugins, Shelf, Values } from './internal/application/gateway/contract.ts';

// value: the brick over the gateways it is handed: the door of each machine's home is asked of homes, and no homes is
// a fleet whose homes have none.
export function over(
    shelf: Shelf,
    values: Values,
    homes: Homes | undefined,
    given: readonly Effect[],
): Extension {
    const settings = new Settings(shelf, values, homes, given);
    return {
        name: 'settings',
        summary:
            'The settings of a machine, each one a named value that is set, read and taken back.',
        grants: [runOnMachine],
        calls: [
            defineCall({
                declaration: set,
                run: async (context, machine, input) => await settings.set(context, machine, input),
            }),
            defineCall({
                declaration: get,
                run: async (context, machine, input) => await settings.get(context, machine, input),
            }),
            defineCall({
                declaration: unset,
                run: async (context, machine, input) =>
                    await settings.unset(context, machine, input),
            }),
        ],
        keys: [
            defineKey({
                name: 'settings',
                wanted: wire.map(wire.text()),
                prepare: async (_context, machine, wanted, gone) =>
                    await prepare(settings, machine, wanted, gone),
                items: named,
            }),
        ],
    };
}

// invariant: the brick gives its calls through the same API an extension does, and is handed the effect of every
// plugin of the store that has one; it reaches for neither, and names none. A setting is found in the plugins of the
// Library when the program hands them, as the plugin brick finds a plugin, and else in the store of the project; the
// values are read and written through the door it is handed, below that folder alone. No door reaches the home of a
// machine of the fleet yet, so a setting that keeps blocks is refused there, having written nothing.

export function compose(
    project: Files,
    given: readonly Effect[],
    library: { readonly [Each in keyof Plugins]?: Plugins[Each] | undefined },
): Extension {
    const store = new Store(project);
    const { plugin, plugins } = library;
    const shelf =
        plugin === undefined || plugins === undefined ? store : new Library({ plugin, plugins });
    return over(shelf, store, undefined, given);
}

// value: a marked block of a space of the program led first in a text, and taken back from it, as a setting's block
// is written: what another brick that keeps one block in a file of the owner writes through; damaged markers refuse,
// and every byte outside the block stays his.

export function lead(
    space: string,
    name: string,
    comment: string,
): readonly [
    lead: (text: string, body: string) => string,
    unlead: (text: string, body: string) => string,
] {
    const mark = { comment, name, space };
    return [(text, body) => led(text, mark, body)[0], (text, body) => take(text, mark, body)[0]];
}
