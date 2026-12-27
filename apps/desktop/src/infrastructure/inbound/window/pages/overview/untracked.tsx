import type { ReactElement } from 'react';

import type { MachineChecks } from '../../../../../application/fleet/model.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { usePage } from '../../shell/context.tsx';
import { useNamed } from '../../shell/named.ts';
import type { Tile } from './post.ts';

// invariant: one statement and one way forward: with Machinefiles right under it to start from, it offers no second
// invariant: way to them.
export function Unchecked({
    health,
    rules,
    started = false,
}: {
    readonly started?: boolean;
    readonly rules?: Tile;
    readonly health: readonly MachineChecks[];
}): ReactElement {
    const { open } = usePage();
    const named = useNamed();
    const one = health.length === 1 ? health[0] : undefined;
    const bare = one?.machinefile === '';
    return (
        <section className="unchecked">
            <h2>Nothing is checked yet</h2>
            <p className="t2">
                {bare
                    ? `${named(one.machine)} follows no Machinefile.${started ? ' Start with one:' : ''}`
                    : 'No check results are available.'}
            </p>
            <div className="next-actions">
                {started ? null : (
                    <button
                        className="btn"
                        onClick={() => {
                            open(
                                !bare && one
                                    ? { page: 'machine', machine: one.machine, tab: 'machinefile' }
                                    : { page: 'library', query: {} },
                            );
                        }}
                        type="button"
                    >
                        {!bare && one ? 'Review Machinefile' : 'Browse Machinefiles'}
                    </button>
                )}
                {rules?.measured === true ? (
                    <button
                        className="lnk"
                        onClick={() => {
                            open({ page: 'rules' });
                        }}
                        type="button"
                    >
                        {rules.value === 0
                            ? 'Choose what Spwn does on its own'
                            : `Spwn does ${plural(rules.value, 'thing')} on its own`}
                    </button>
                ) : null}
            </div>
        </section>
    );
}
