import type { Block, Setting } from '@spwn/core/extension/display';
import { useState } from 'react';
import type { ReactElement } from 'react';

import {
    Button,
    Form,
    Section,
    Segment,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Freshened } from '../../../application/gateway/shell.ts';
import type { Hands } from './cells.tsx';
import { beside, switched } from './drawn.tsx';
import type { Freshen } from './freshened.ts';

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

/** What the window says of a fresh memory: the button, the question it asks, its two answers, and the wait. */
export const FRESH = {
    ask: 'Start with a fresh memory',
    asking: "Spwn Next moves memory.db aside, under a new name in its folder, and starts its engine with an empty memory. Nothing is deleted, and your machines' disks stay.",
    no: 'Cancel',
    yes: 'Move it aside and start',
} as const;

// value: where the owner stands with a fresh memory: not asked, asked, the yes given and being done, or what it became.
type Freshening =
    | Freshened
    | { readonly state: 'asked' }
    | { readonly state: 'moving' }
    | { readonly state: 'none' };

// value: words of the process as a sentence of the window: a capital first, a full stop last.
function sentence(words: string): string {
    const trimmed = words.trim().replace(/\.$/v, '');
    return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}.`;
}

/** What a fresh memory became, as the window says it. */
export function freshSaid(done: Freshened): string {
    return done.state === 'aside'
        ? `memory.db was set aside as ${done.aside}. The engine starts again with an empty memory.`
        : sentence(done.why);
}

/**
 * The repair of a memory of another shape, under the engine's refusal: a press asks first, and only the owner's yes
 * is handed on, to move the memory aside and start the engine again; what it became is said.
 */
export function Fresh({ fresh }: { readonly fresh: Freshen }): ReactElement {
    const [stage, staged] = useState<Freshening>({ state: 'none' });
    if (stage.state === 'aside') {
        return (
            <div className="fresh">
                <span role="status">{freshSaid(stage)}</span>
            </div>
        );
    }
    if (stage.state === 'none' || stage.state === 'refused') {
        return (
            <div className="fresh">
                {stage.state === 'refused' ? (
                    <span role="status">{freshSaid(stage)}</span>
                ) : undefined}
                <Button
                    label={FRESH.ask}
                    press={() => {
                        staged({ state: 'asked' });
                    }}
                    small
                    weight="primary"
                />
            </div>
        );
    }
    return (
        <div aria-label={FRESH.ask} className="fresh" role="group">
            <span>{FRESH.asking}</span>
            <Button
                busy={stage.state === 'moving'}
                label={FRESH.yes}
                press={() => {
                    staged({ state: 'moving' });
                    fresh(staged);
                }}
                small
                weight="danger"
            />
            <Button
                label={FRESH.no}
                off={stage.state === 'moving'}
                press={() => {
                    staged({ state: 'none' });
                }}
                small
                weight="plain"
            />
        </div>
    );
}
