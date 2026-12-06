import { useState } from 'react';
import type { ReactElement } from 'react';

import { Button } from '../../../../../../ui/components/package/src/index.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { placeOf, running, shown } from '../../../application/operations/state.ts';
import type { Operation, Operations } from '../../../application/operations/state.ts';
import { OperationActs } from './placed.tsx';
import type { Handling } from './placed.tsx';
import { Progress } from './progress.tsx';

/** What the tray is called in the window (plan amendment 162: "In progress"). */
export const TRAY = 'In progress';

/**
 * The tray of the toolbar (LONG-ACTIONS section 5.1, 4): it counts the operations that run, and its popover lists
 * them, then the ones that ended while the window watched, each with Cancel or Dismiss and Show, which opens its place.
 * It is drawn only once there is something to list.
 */
export function Tray({
    handling,
    operations,
    show,
}: {
    readonly handling: Handling;
    readonly operations: Operations;
    readonly show: (page: string) => void;
}): ReactElement | undefined {
    const [open, opened] = useState(false);
    const listed = shown(operations);
    if (listed.length === 0) {
        return undefined;
    }
    const count = running(operations).length;
    return (
        <div className="tray">
            <button
                aria-expanded={open}
                aria-label={`${TRAY}: ${String(count)}`}
                className="ib tray-count"
                onClick={() => {
                    opened(!open);
                }}
                title={TRAY}
                type="button"
            >
                <span className="tray-said">{TRAY}</span>
                <span className="n">{count}</span>
            </button>
            {open ? (
                <div aria-label={TRAY} className="tray-pop" role="dialog">
                    {listed.map((one) => (
                        <Listed
                            handling={handling}
                            key={one.id}
                            operation={one}
                            show={(page) => {
                                opened(false);
                                show(page);
                            }}
                        />
                    ))}
                </div>
            ) : undefined}
        </div>
    );
}

function Listed({
    handling,
    operation,
    show,
}: {
    readonly handling: Handling;
    readonly operation: Operation;
    readonly show: (page: string) => void;
}): ReactElement {
    const place = placeOf(operation, AROUND.images);
    return (
        <Progress
            actions={
                <>
                    <OperationActs handling={handling} operation={operation} />
                    {place === undefined ? undefined : (
                        <Button
                            label="Show"
                            press={() => {
                                show(place);
                            }}
                            small
                            weight="plain"
                        />
                    )}
                </>
            }
            operation={operation}
            why={handling.why(operation.id)}
        />
    );
}
