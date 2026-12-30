import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import {
    heard,
    last,
    line,
    valueOf,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Composed } from '../../../shell/composed.tsx';
import type { PageModule } from '../../../shell/modules.ts';

// value: the instant the proofs draw at, the harness's clock.
export const NOW = Date.parse('2026-12-13T10:00:00Z');

export function fixture(variant: Variant): Fleet {
    return fixtureFleet({
        timer: { after: () => () => undefined, now: () => new Date(NOW) },
        variant,
    });
}

// value: a page drawn in the shell on the fixture at the address given, with the shell of the app when one is handed.
export function hosted(
    page: PageModule,
    address: string,
    options: { readonly fleet?: Fleet; readonly shell?: Shell; readonly variant?: Variant } = {},
): ReactElement {
    globalThis.history.replaceState(null, '', address);
    return (
        <Composed
            clock={() => NOW}
            find={() => undefined}
            fleet={options.fleet ?? fixture(options.variant ?? 'drawn')}
            pages={[page]}
            {...(options.shell === undefined ? {} : { shell: options.shell })}
            tabs={[]}
        />
    );
}

// value: a text as one line of single spaces, the narrow no-break space too, as an owner reads it.
export const flat = (text: string): string => text.replaceAll(NB, ' ').replaceAll(/\s+/gu, ' ');

// value: journal records from several days with successful, refused and failed calls.
export function historyOf() {
    const { engine, fleet } = told();
    const reads = heard(fleet.journal);
    engine.of('journal.show')[0]?.tell(
        line({
            answer: {
                lines: [
                    { at: '2026-12-13T03:12:00Z', actor: 'upkeep', call: 'new', outcome: 'done' },
                    {
                        at: '2026-12-12T03:00:00Z',
                        actor: 'upkeep',
                        call: 'old',
                        outcome: 'refused',
                        failure: 'not.allowed',
                    },
                    {
                        at: '2026-12-11T03:00:00Z',
                        call: 'unsigned',
                        outcome: 'failed',
                        failure: 'plugin.failed',
                    },
                    {
                        at: '2026-12-13T08:00:00Z',
                        actor: 'upkeep',
                        call: 'day',
                        target: 'tmp-x',
                        sentence: 'The file is missing.',
                        outcome: 'done',
                    },
                ],
            },
        }),
    );
    const entries = valueOf(last(reads));
    if ('unserved' in entries) {
        throw new Error('No journal');
    }
    return entries;
}
