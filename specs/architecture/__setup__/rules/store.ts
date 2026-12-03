import { listOf, parsed } from '../fields.ts';
import { extensions } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { entries } from './configured.ts';

function lastOf(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

// value: every name a plugin of the store gives a machine, its own and each command it provides, with the plugin.
function given(tree: Tree): ReadonlyMap<string, string> {
    const had = new Map<string, string>();
    for (const entry of entries(tree)) {
        const provides = listOf(parsed(tree.files.read(`${entry}.yaml`))?.provides);
        for (const name of [...provides, lastOf(entry)]) {
            had.set(name, entry);
        }
    }
    return had;
}

function features(tree: Tree): readonly string[] {
    const had = given(tree);
    return extensions(tree).flatMap((extension) => {
        const entry = had.get(lastOf(extension));
        return entry === undefined
            ? []
            : [
                  `${extension}: has the name of what the plugin ${entry} gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store`,
              ];
    });
}

// invariant: no extension has the name of a plugin of the store, or of a command a plugin provides.
export const featured: Rule = {
    check: features,
    id: 'V-04',
    name: 'an extension is a feature, never a thing a machine can have',
    protects:
        'the list of extensions stays the short list of what spwn can do: an app, a setting or a skill is held by a plugin of the store',
};

const claimsLockdown = /^lockdown\s*:/mu;

function lockdowns(tree: Tree): readonly string[] {
    return [...tree.zones.values()].flatMap((zone) =>
        tree.files
            .list(`${zone.path}/images`)
            .filter((entry) => !entry.folder && entry.name.endsWith('.yaml'))
            .map((entry) => `${zone.path}/images/${entry.name}`)
            .filter((file) => claimsLockdown.test(tree.files.read(file) ?? ''))
            .map(
                (file) =>
                    `${file}: says \`lockdown\`: the proof of lockdown is the hypervisor's, and the document of an image never claims it`,
            ),
    );
}

// invariant: a guest that is not locked down never runs on the network: the brick that starts a machine proves it,
// and no document of an image claims it.
export const lockdown: Rule = {
    check: lockdowns,
    id: 'S-07',
    name: "the proof of lockdown is the hypervisor's",
    protects:
        'a guest that is not locked down never runs on the network: the proof is given by the brick that starts a machine, and the document of an image never claims it',
};
