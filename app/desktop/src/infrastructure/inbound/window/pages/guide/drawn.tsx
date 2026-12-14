import { Dot } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Ran } from '../../../../../application/fleet/gateway.ts';
import type { Guiding, Said, Walked } from './guiding.ts';
import type { Step } from './walk.ts';

// value: what a step is drawn from: the Guide as read, the name as typed, whether an act of it runs, what its last act
// value: answered, and a press, which runs an act and hears what it became.
export type Drawn = {
    readonly app: string;
    readonly busy: boolean;
    readonly name: string;
    readonly press: (act: () => Promise<Ran>, then?: (ran: Ran) => void) => void;
    readonly ran: Ran | undefined;
    readonly type: (name: string) => void;
    readonly walked: Walked;
};

// value: a step with the ways out of it: on to the next, the name saved on the way, and the Guide finished, on
// value: Settings when it is asked.
export type Stepped = {
    readonly drawn: Drawn;
    readonly finish: (to?: 'settings') => void;
    readonly guiding: Guiding;
    readonly next: () => void;
    readonly save: () => void;
    readonly step: Step;
};

export function Stated({ said: [tone, text] }: { readonly said: Said }): ReactElement {
    return (
        <span className="st">
            <Dot tone={tone} />
            {text}
        </span>
    );
}

export function Arrowed({ children }: { readonly children: string }): ReactElement {
    return (
        <>
            {children} <span aria-hidden="true">→</span>
        </>
    );
}
