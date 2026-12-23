import { TREE_EVERY } from '../watch.ts';
import type { Link } from '../watched.ts';
import { whenAvailable } from './asked.ts';
import { healthOf } from './observed.ts';

// value: the Machinefile each machine follows, by the machine's id: the Library's own id, or the path of a file.
export type Files = ReadonlyMap<string, string>;

// invariant: the machines are drawn without it. It is asked beside them, says no wait and no failure of its own, and an
// invariant: engine that cannot answer leaves the last files known, or none.
export function filesFollowed(link: Link, heard: (files: Files) => void): () => void {
    const { waits: _, ...quiet } = link;
    return whenAvailable(
        quiet,
        { call: 'checks.list', input: {}, word: {} },
        (told) => {
            const read = told.kind === 'answer' ? healthOf(told.answer) : undefined;
            if (read !== undefined) {
                heard(
                    new Map(
                        read
                            .filter((one) => one.machinefile !== '')
                            .map((one) => [one.machine, one.machinefile]),
                    ),
                );
            }
        },
        { every: TREE_EVERY },
    );
}
