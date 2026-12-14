import type { ReactElement, ReactNode } from 'react';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Route } from '../../../../../../application/routes/route.ts';
import { Asked } from '../../../shell/ask.tsx';
import { Announced, Navigated } from '../../../shell/navigation.tsx';
import { Sourced } from '../source.tsx';

import sheet from '../extensions.css?inline';

// value: what a drawing heard: the acts asked, the routes opened or filtered, the sentences said.
export type Heard = {
    readonly asked: Act[];
    readonly opened: Route[];
    readonly said: string[];
};

export function heard(): Heard {
    return { asked: [], opened: [], said: [] };
}

// invariant: a test answers every act it is asked with yes, so what runs after a confirmation is seen.
export function drawn(children: ReactNode, fleet: Fleet, got: Heard, route?: Route): ReactElement {
    const ask: Ask = async (act) => {
        got.asked.push(act);
        await Promise.resolve();
        return { kind: 'yes' };
    };
    const routed = (to: Route): void => {
        got.opened.push(to);
    };
    return (
        <Announced.Provider
            value={(said) => {
                got.said.push(said);
            }}
        >
            <Asked.Provider value={ask}>
                <Navigated.Provider
                    value={{
                        filter: routed,
                        open: routed,
                        route: route ?? { page: 'extensions' },
                        tabs: [],
                    }}
                >
                    <Sourced.Provider value={fleet}>
                        <style>{sheet}</style>
                        {children}
                    </Sourced.Provider>
                </Navigated.Provider>
            </Asked.Provider>
        </Announced.Provider>
    );
}
