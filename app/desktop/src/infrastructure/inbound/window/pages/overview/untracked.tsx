import type { ReactElement } from 'react';

import type { MachineChecks } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';
import type { Tile } from './post.ts';

export function Unchecked({
    health,
    rules,
}: {
    readonly rules?: Tile;
    readonly health: readonly MachineChecks[];
}): ReactElement {
    const { open } = usePage();
    const one = health.length === 1 ? health[0] : undefined;
    const bare = one?.machinefile === '';
    return (
        <section className="unchecked">
            <h2>Nothing is checked yet</h2>
            <p className="t2">
                {bare
                    ? `${one.machine} follows no Machinefile.`
                    : 'No check results are available.'}
            </p>
            <div className="next-actions">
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
                {rules?.measured === true ? (
                    <button
                        className="lnk"
                        onClick={() => {
                            open({ page: 'rules' });
                        }}
                        type="button"
                    >
                        Rules · {rules.value} {rules.of}
                    </button>
                ) : null}
            </div>
        </section>
    );
}
