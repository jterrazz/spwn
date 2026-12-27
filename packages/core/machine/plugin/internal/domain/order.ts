import { cycle, unknown } from '../../contract/modes.ts';

// value: what a plugin requires on the machine it is installed on, by its Library name, and whether a source holds
// it: the `requires` of its file, and the plugin that gives the way of the method chosen for that machine.
export type Requires = (name: string) => readonly [needs: readonly string[], held: boolean];

// invariant: the order plugins are installed in: each after every plugin it requires, each once however many
// require it, and those asked first in the order asked. A plugin no source holds, asked or required, refuses the
// whole order before anything is installed, and so does a ring of plugins that require each other, named round.
export function order(wanted: readonly string[], requires: Requires): readonly string[] {
    const ordered: string[] = [];
    const done = new Set<string>();
    const path: string[] = [];
    const visit = (name: string, by: string): void => {
        if (done.has(name)) {
            return;
        }
        const at = path.indexOf(name);
        if (at !== -1) {
            throw cycle.of([...path.slice(at), name].join(' requires '));
        }
        const [needs, held] = requires(name);
        if (!held) {
            throw unknown.of(by === '' ? name : `${name}, which ${by} requires`);
        }
        path.push(name);
        for (const need of needs) {
            visit(need, name);
        }
        path.pop();
        done.add(name);
        ordered.push(name);
    };
    for (const name of wanted) {
        visit(name, '');
    }
    return ordered;
}
