import type { Store } from '../store.ts';
import { healthOf } from './observed.ts';

// value: the Machinefile each machine follows, by the machine's id: the Library's own id, or the path of a file.
export type Files = ReadonlyMap<string, string>;

// invariant: the machines are drawn without it. It is watched beside them, says no wait and no failure of its own, and an
// invariant: engine that cannot answer leaves the last files known, or none.
export function filesFollowed(store: Store, heard: (files: Files) => void): () => void {
    return store.follow({ call: 'checks.list', quiet: true, read: healthOf, what: 'checks' })(
        (read) => {
            if (read.kind === 'read') {
                heard(
                    new Map(
                        read.value
                            .filter((one) => one.machinefile !== '')
                            .map((one) => [one.machine, one.machinefile]),
                    ),
                );
            }
        },
    );
}
