import type { Block, Setting } from '@spwn/core/extension/display';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import {
    Button,
    Form,
    Section,
    Segment,
    Sheet,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Staged, Stages } from '../../../application/gateway/engine.ts';
import type { Hands } from './cells.tsx';
import { beside, switched } from './drawn.tsx';

// invariant: a setting is changed only by the buttons its document declares: an option of a choice makes its own,
// invariant: and a switch the one of its press, so the window turns nothing itself and draws what is read back.
function controlled(row: Setting, hands: Hands): ReactElement {
    const { control } = row;
    if (control.kind === 'switch') {
        return switched(row.label, control, hands);
    }
    return (
        <Segment
            label={row.label}
            options={control.options.map((option) => option.action.label)}
            pick={(_label, at) => {
                const option = control.options[at];
                if (option !== undefined) {
                    hands.act(option.action);
                }
            }}
            picked={control.options.findIndex((option) => option.picked)}
        />
    );
}

/** A form under its title: each setting over what it does, then the control that changes it. */
export function Formed({
    block,
    hands,
}: {
    readonly block: Extract<Block, { readonly kind: 'form' }>;
    readonly hands: Hands;
}): ReactElement {
    return (
        <Section aside={beside(block.aside)} title={block.title}>
            <Form
                rows={block.rows.map((row) => ({
                    control: controlled(row, hands),
                    detail: row.detail,
                    label: row.label,
                }))}
            />
        </Section>
    );
}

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
