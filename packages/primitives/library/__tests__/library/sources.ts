import { Copies } from './copies.adapter.ts';
import { Mapped } from './filesystem.adapter.ts';

// value: what ships, in memory: a plugin and the pack that names it.
export function shipped(): Mapped {
    return new Mapped({
        'plugins/git.yaml': 'kind: plugin\nsummary: Git.\n',
        'packs/agent-ready.yaml': "kind: pack\nsummary: Ready.\nplugins: ['@spwn/git']\n",
    });
}

export const tools = 'https://github.com/acme/tools.git';
export const gadgets = 'https://github.com/acme/gadgets.git';

// value: two repositories a fake can reach: one that holds the layout of the Library, one whose folder of plugins is named by one.
export function reachable(): Copies {
    const copies = new Copies();
    copies.reachable.set(tools, [
        {
            changed: [],
            files: new Mapped({ 'plugins/lint.yaml': 'kind: plugin\nsummary: Lint.\n' }),
            id: 'c1',
        },
    ]);
    copies.reachable.set(gadgets, [
        { changed: [], files: new Mapped({ 'plugin/old.yaml': 'kind: plugin\n' }), id: 'k1' },
    ]);
    return copies;
}
