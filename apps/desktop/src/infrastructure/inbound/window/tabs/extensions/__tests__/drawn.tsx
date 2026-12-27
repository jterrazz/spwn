import type { ReactElement, ReactNode } from 'react';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { working } from '../../../../../../application/gateway/work.ts';
import type { Route } from '../../../../../../application/routes/route.ts';
import { Waiting } from '../../../parts/wait.tsx';
import { PageGiven } from '../../../shell/context.tsx';

// value: what a drawing heard: the acts asked, the routes opened or filtered, the sentences said, the works that failed;
// value: and the shell of the app it is drawn in, none in a page alone.
export type Heard = {
    readonly asked: Act[];
    readonly failed: unknown[];
    readonly opened: Route[];
    readonly said: string[];
    readonly shell?: Shell;
};

export function heard(): Heard {
    return { asked: [], failed: [], opened: [], said: [] };
}

// invariant: the fake answers with the name when asked to type it, otherwise with yes.
export function drawn(children: ReactNode, fleet: Fleet, got: Heard, route?: Route): ReactElement {
    const ask: Ask = async (act) => {
        got.asked.push(act);
        await Promise.resolve();
        return act.typed === undefined ? { kind: 'yes' } : { kind: 'typed', name: act.typed };
    };
    const routed = (to: Route): void => {
        got.opened.push(to);
    };
    const work = working((error) => {
        got.failed.push(error);
    });
    return (
        <PageGiven.Provider
            value={{
                announce: (said) => {
                    got.said.push(said);
                },
                ask,
                begin: work.begin,
                clock: () => Date.parse('2026-12-13T10:00:00Z'),
                filter: routed,
                fleet,
                open: routed,
                route: route ?? { page: 'extensions' },
                tabs: [],
                ...(got.shell === undefined ? {} : { shell: got.shell }),
            }}
        >
            <Waiting />
            {children}
        </PageGiven.Provider>
    );
}
