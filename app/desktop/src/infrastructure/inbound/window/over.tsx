import { useState } from 'react';
import type { ReactElement } from 'react';

import { Badge, Dropped, Field, Guide } from '../../../../../../ui/components/package/src/index.ts';
import type { Navigation, NavigationEntry } from '../../../application/gateway/engine.ts';
import { opened } from '../../../application/navigation/state.ts';
import type { Action, Block } from '../../../application/page/document.ts';
import { marked, Pressed } from './cells.tsx';
import type { Hands } from './cells.tsx';
import { called } from './formed.ts';
import { Icon } from './icons.tsx';
import type { Act } from './moves.ts';

// invariant: what is typed in the field of a step leaves with the calls of that step, as the argument the field
// invariant: names; a button that opens a page carries nothing.
function carrying(action: Action, argument: string | undefined, typed: string): Action {
    return action.kind === 'open' || argument === undefined
        ? action
        : { ...action, arguments: { ...action.arguments, [argument]: typed } };
}

/** A walk, drawn over the window: a press on a step opens its page, and the step it is on is drawn beside them. */
export function Walked({
    block,
    hands,
}: {
    readonly block: Extract<Block, { readonly kind: 'steps' }>;
    readonly hands: Hands;
}): ReactElement {
    const { field } = block.on;
    const [typed, type] = useState(field?.text ?? '');
    return (
        <Guide
            actions={block.on.actions.map((action) => (
                <Pressed
                    action={carrying(action, field?.argument, typed)}
                    hands={hands}
                    key={`${called(action)}:${action.label}`}
                    small={false}
                />
            ))}
            detail={block.on.detail}
            foot={block.foot}
            label={block.on.label}
            needed={block.on.needed}
            says={block.on.says}
            state={
                field === undefined ? (
                    block.on.badge === undefined ? undefined : (
                        <Badge text={block.on.badge.text} tone={block.on.badge.tone} />
                    )
                ) : (
                    <Field hint={field.label} label={field.label} text={typed} type={type} />
                )
            }
            steps={block.steps.map((step) => ({
                current: step.current,
                key: step.opens,
                label: step.label,
                press: () => {
                    hands.act({
                        kind: 'open',
                        label: step.label,
                        page: step.opens,
                        weight: 'plain',
                    });
                },
                tone: step.tone,
            }))}
            title={block.title}
        />
    );
}

/**
 * The inbox, dropped from the top bar: what needs the owner, then what can wait, each row the page that answers
 * it. A press on a row opens that page and leaves the inbox.
 */
export function Inbox({
    act,
    inbox,
    leave,
}: {
    readonly act: Act;
    readonly inbox: NonNullable<Navigation['inbox']>;
    readonly leave: () => void;
}): ReactElement {
    const rows = (
        entries: readonly NavigationEntry[],
    ): Parameters<typeof Dropped>[0]['groups'][number]['rows'] =>
        entries.map((entry) => ({
            current: false,
            key: `${entry.page}:${entry.label}`,
            label: entry.label,
            mark: marked(entry),
            press: () => {
                leave();
                act((state) => opened(state, entry.page));
            },
        }));
    return (
        <Dropped
            groups={[
                { rows: rows(inbox.needs), title: 'Needs you' },
                { rows: rows(inbox.waits), title: 'Can wait' },
            ]}
            label="Inbox"
            leave={leave}
        />
    );
}

// invariant: the inbox is the engine's: with none given, its button says so and opens nothing; with one, a press
// invariant: drops it over the page, and a press on a row, beside it, or Escape, leaves it.
/** The button of the inbox in the top bar, marked while something waits there, and the inbox it drops. */
export function Waiting({
    act,
    navigation,
}: {
    readonly act: Act;
    readonly navigation: Navigation;
}): ReactElement {
    const waits = navigation.waiting?.inbox ?? 0;
    const [dropped, drop] = useState(false);
    const { inbox } = navigation;
    return (
        <>
            <button
                aria-disabled={inbox === undefined ? 'true' : undefined}
                aria-expanded={inbox === undefined ? undefined : dropped}
                aria-label={waits === 0 ? 'Inbox' : `Inbox, ${String(waits)} need you`}
                className="ib"
                onClick={() => {
                    drop(inbox !== undefined && !dropped);
                }}
                title={inbox === undefined ? 'The engine gives no inbox' : 'Inbox'}
                type="button"
            >
                <Icon name="inbox" />
                {waits === 0 ? undefined : <span className="pip" />}
            </button>
            {inbox !== undefined && dropped ? (
                <Inbox
                    act={act}
                    inbox={inbox}
                    leave={() => {
                        drop(false);
                    }}
                />
            ) : undefined}
        </>
    );
}
