import type { Extension } from '../../../../extension/extension.ts';
import { refused } from '../../../host/host.ts';

// value: a history a part declares, as the memory keeps it: the name of its store and the one line it says.
export type Kept = { readonly name: string; readonly says: string };

// invariant: the histories every part declares, each kept in a store named `<part>.<history>`; a name the memory
// already keeps refuses the engine.
export function historiesOf(
    parts: readonly Extension[],
    taken: readonly string[],
): readonly Kept[] {
    const kept: Kept[] = [];
    for (const part of parts) {
        for (const history of part.histories ?? []) {
            const name = `${part.name}.${history.name}`;
            if ([...taken, ...kept.map((one) => one.name)].includes(name)) {
                throw refused.of(
                    `the history ${history.name} of ${part.name}: the memory already keeps a store ${name}`,
                );
            }
            kept.push({ name, says: history.description });
        }
    }
    return kept;
}
