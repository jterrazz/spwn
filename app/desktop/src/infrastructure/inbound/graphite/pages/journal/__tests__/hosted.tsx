import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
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
