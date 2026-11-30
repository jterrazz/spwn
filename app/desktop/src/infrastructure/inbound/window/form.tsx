import type { Block, Setting } from '@spwn/extension';
import type { ReactElement } from 'react';

import {
    Form,
    Section,
    Segment,
    Switch,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Hands } from './cells.tsx';
import { beside } from './drawn.tsx';
import { called } from './formed.ts';

// invariant: a setting is changed only by the buttons its document declares: an option of a choice makes its own,
// invariant: and a switch the one of its press, so the window turns nothing itself and draws what is read back.
function controlled(row: Setting, hands: Hands): ReactElement {
    const { control } = row;
    if (control.kind === 'switch') {
        return (
            <Switch
                busy={hands.pending.includes(called(control.press))}
                label={row.label}
                on={control.on}
                press={() => {
                    hands.act(control.press);
                }}
            />
        );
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
