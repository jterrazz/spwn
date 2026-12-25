import { background } from '../../../../../../kernel/confirmation/context.ts';
import { composed } from '../../../../composition.ts';
import type { Given } from '../../../../composition.ts';
import { source } from '../../../../internal/application/source.ts';
import { confine, escalates } from '../../__setup__/bench.ts';
import { Shelf } from '../../__setup__/shelf.adapter.ts';
import { following, readers } from '../../__setup__/store.ts';
import { rootOf } from '../../__setup__/sudo.adapter.ts';
import { World } from '../../__setup__/world.adapter.ts';
import type { System } from '../../__setup__/world.adapter.ts';

export const context = background();
const encoder = new TextEncoder();

// value: a tool apt, Homebrew and uv can each install.
export const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        uv: tool\n";

// value: a tool Bun can install too.
const global =
    "kind: plugin\nsummary: 'A global tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        bun: tool\n        uv: tool\n";

// value: Node, which apt and mise install.
export const node =
    "kind: plugin\nsummary: 'Node.'\napp:\n    install:\n        apt: [nodejs]\n        mise: node\n";

// value: a tool a script installs, seen by the file it makes.
const made =
    "kind: plugin\nsummary: 'A made tool.'\napp:\n    install:\n        script:\n            - run: 'make-it'\n              installed-if: { path: ~/.made }\n";

// value: a plugin that installs nothing: a check alone.
const watched =
    "kind: plugin\nsummary: 'A watch.'\nchecks:\n    - name: watched\n      summary: 'Whether it is watched.'\n      fix: 'Watch it.'\n";

// value: a formula and two casks of a Mac, each Homebrew's alone.
const kit = "kind: plugin\nsummary: 'A kit.'\napp:\n    install:\n        brew: kit\n";
const zed = "kind: plugin\nsummary: 'An editor.'\napp:\n    install:\n        cask: zed\n";
const pad = "kind: plugin\nsummary: 'A pad.'\napp:\n    install:\n        cask: pad\n";

// value: an invented token.
export const token = `tk-${'4f9Zq7'.repeat(6)}`;

export const library = {
    beside: new Map([
        ['@fleet/kit', kit],
        ['@fleet/zed', zed],
        ['@fleet/pad', pad],
        ['@fleet/tool', tool],
        ['@fleet/global', global],
        ['@fleet/node', node],
        ['@fleet/made', made],
        ['@fleet/watched', watched],
    ]),
    store: true,
};

// value: a machine of the world named dev, an Ubuntu unless said, that follows a file with the documents given, and
// the read of its apps.
export function world(
    documents: Readonly<Record<string, string>> | undefined,
    os: System = 'linux',
): {
    readonly dev: World & {
        readonly part: ReturnType<typeof composed>['part'];
        readonly shelf: Shelf;
    };
    readonly shelf: Shelf;
    readonly read: () => ReturnType<ReturnType<typeof composed>['standing']>;
} {
    const shelf = new Shelf();
    const given: Given = {
        confine,
        declared: following(documents),
        escalates,
        ...readers(library),
        pack: async () => await Promise.resolve([new Uint8Array(), false] as const),
        root: rootOf,
        shelf,
    };
    const { part, standing } = composed(given);
    const dev = Object.assign(new World('dev', part, os), { part, shelf });
    return { dev, read: async () => await standing(context, dev), shelf };
}

// value: the record of an install of the tool on dev, by the way given, from the plugin as the text given says it.
export function record(
    way: string,
    text: string,
    more: Readonly<Record<string, unknown>> = {},
): string {
    return JSON.stringify({
        added: ['tool'],
        kind: 'install',
        machine: 'dev',
        names: ['tool'],
        plugin: '@fleet/tool',
        source: source(encoder.encode(text), []),
        way,
        ...more,
    });
}
