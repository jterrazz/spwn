import type { ReactElement } from 'react';

import type { MachineChecks } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';

export function Unchecked({ health }: { readonly health: readonly MachineChecks[] }): ReactElement {
    const { open } = usePage();
    const one = health.length === 1 ? health[0] : undefined;
    const bare = one?.machinefile === '';
    return (
        <section className="unchecked">
            <h2>Nothing is checked yet</h2>
            <p className="t2">
                {bare
                    ? one.machine + ' follows no Machinefile.'
                    : 'No check results are available.'}
            </p>
            <button
                className="btn"
                type="button"
                onClick={() =>
                    open(
                        !bare && one
                            ? { page: 'machine', machine: one.machine, tab: 'machinefile' }
                            : { page: 'library', query: {} },
                    )
                }
            >
                {!bare && one ? 'Review Machinefile' : 'Browse Machinefiles'}
            </button>
        </section>
    );
}
