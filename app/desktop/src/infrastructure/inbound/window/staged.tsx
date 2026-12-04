import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { Button, Sheet } from '../../../../../../ui/components/package/src/index.ts';
import type { Staged, Stages } from '../../../application/gateway/engine.ts';

// value: how a step of New machine is said, by where the stage stands: running now, done before it, or waiting.
function stepOf(text: string, standing: 'done' | 'running' | 'waits'): ReactElement {
    return (
        <li className="ui-quiet" key={text}>
            {`${text} · ${standing}`}
        </li>
    );
}

// invariant: the sheet says the two steps of New machine and which one runs, in words alone: it draws no bar and no
// invariant: share, since the engine measures none (plan amendment 146, GUI-A3 (1)).
function Stage({
    hide,
    stage,
}: {
    readonly hide: () => void;
    readonly stage: Staged;
}): ReactElement {
    const { image, machine, step } = stage;
    const fetching = step === 'fetch';
    return (
        <Sheet
            actions={<Button label="Hide" press={hide} small={false} weight="plain" />}
            detail={
                fetching
                    ? `Step 1 of 2: fetching ${image}, which this Mac does not hold.`
                    : `Step 2 of 2: making ${machine} of ${image}.`
            }
            field={
                <ol>
                    {stepOf(`Fetch ${image}`, fetching ? 'running' : 'done')}
                    {stepOf(`Make ${machine} of ${image}`, fetching ? 'waits' : 'running')}
                </ol>
            }
            leave={hide}
            title={`New machine ${machine}`}
        />
    );
}

/**
 * The sheet of New machine while it is made in stages, as the engine framed says them: drawn while a stage runs,
 * until it is hidden; a stage that changes is drawn again, and none closes it.
 */
export function Staging({
    stages,
}: {
    readonly stages: Stages['stages'];
}): ReactElement | undefined {
    const [stage, stand] = useState<Staged | undefined>(undefined);
    const [hidden, hide] = useState<Staged | undefined>(undefined);
    useEffect(() => stages?.(stand), [stages]);
    return stage === undefined || hidden === stage ? undefined : (
        <Stage
            hide={() => {
                hide(stage);
            }}
            stage={stage}
        />
    );
}
