import type { Navigation } from '@spwn/core/extension/display';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Space } from '../../../application/gateway/engine.ts';
import { opened } from '../../../application/navigation/state.ts';
import { whyOf } from '../../../application/operations/state.ts';
import type { Operation } from '../../../application/operations/state.ts';
import type { Desk, Held } from './desk.ts';
import type { Handling } from './form.tsx';
import { cancelling, makingPages, Placed, skeletoned } from './placed.tsx';
import { Tray } from './tray.tsx';

/**
 * What the window draws of the operations: what can be done with one; the machines being made, by the page each opens,
 * whose rows say where their make stands whether the engine lists them yet or not; the tree with the ones it does not
 * list added; the tray; the operations placed on the open page; and the make of the machine the open page is of, when
 * one runs.
 */
export type Operated = {
    readonly handling: Handling;
    readonly here: ReactElement;
    readonly made: ReadonlyMap<string, Operation>;
    readonly making: Operation | undefined;
    readonly navigation: Navigation<Space>;
    readonly tray: ReactElement;
};

/** The operations of the desk's store, as the window draws them (LONG-ACTIONS section 5). */
export function useOperated(held: Desk, all: Held): Operated {
    const { operations, state } = all;
    const made = useMemo(() => makingPages(operations), [operations]);
    const navigation = useMemo(
        () => skeletoned(all.navigation, made, operations.named),
        [all.navigation, made, operations.named],
    );
    const handling = useMemo(
        () => ({
            cancel: (operation: Operation) => {
                held.make(cancelling(operation));
            },
            forget: held.forget,
            why: (id: string) => whyOf(operations, id),
        }),
        [held, operations],
    );
    const making = [...made.entries()].find(
        ([page]) => state.page === page || state.page.startsWith(`${page}/`),
    )?.[1];
    return {
        handling,
        here: <Placed handling={handling} operations={operations} page={state.page} />,
        made,
        making,
        navigation,
        tray: (
            <Tray
                handling={handling}
                operations={operations}
                show={(page) => {
                    held.act((now) => opened(now, page));
                }}
            />
        ),
    };
}
