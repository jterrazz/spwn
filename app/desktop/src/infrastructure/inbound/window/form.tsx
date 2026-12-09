import type { Block, Setting } from '@spwn/core/extension/display';
import { useContext, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import {
    Button,
    Form,
    Section,
    Segment,
    Sheet,
} from '../../../../../../ui/components/package/src/index.ts';
import { named } from '../../../application/gateway/shell.ts';
import type { Freshened, Shell } from '../../../application/gateway/shell.ts';
import { unended } from '../../../application/operations/state.ts';
import type { Operation } from '../../../application/operations/state.ts';
import type { Hands } from './cells.tsx';
import { beside, switched } from './drawn.tsx';
import { Named, useNamed } from './engine-line.ts';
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
    asking: "Spwn moves memory.db aside, under a new name in its folder, and starts its engine with an empty memory. Nothing is deleted, and your machines' disks stay.",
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
    const asking = useNamed(FRESH.asking);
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
            <span>{asking}</span>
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

/** What can be done with an operation drawn in its place or in the tray, and the engine's words of its failure. */
export type Handling = {
    readonly cancel: (operation: Operation) => void;
    readonly forget: (id: string) => void;
    readonly why: (id: string) => string | undefined;
};

/**
 * The buttons of an operation drawn in its place or in the tray: Cancel while it runs and can be, Dismiss once it
 * ended, and Show, which opens its place, where one is handed.
 */
export function OperationActs({
    handling,
    operation,
    show,
}: {
    readonly handling: Handling;
    readonly operation: Operation;
    readonly show?: (() => void) | undefined;
}): ReactElement {
    const runs = unended(operation);
    return (
        <>
            {runs && operation.cancellable && operation.state !== 'cancelling' ? (
                <Button
                    label="Cancel"
                    press={() => {
                        handling.cancel(operation);
                    }}
                    small
                    weight="plain"
                />
            ) : undefined}
            {runs ? undefined : (
                <Button
                    label="Dismiss"
                    press={() => {
                        handling.forget(operation.id);
                    }}
                    small
                    weight="plain"
                />
            )}
            {show === undefined ? undefined : (
                <Button label="Show" press={show} small weight="plain" />
            )}
        </>
    );
}

/** What the window says when Quit Spwn waits on what runs: its title, its two answers, and what it says of them. */
export const QUITTING = {
    cancel: 'Cancel them and quit',
    title: 'Quit Spwn?',
    wait: 'Wait',
} as const;

/** The sentence of the question, naming each operation that runs, in the engine's labels, and the app that quits. */
export function quittingSaid(running: readonly string[], app: string): string {
    const listed = running.join(', ');
    return running.length === 1
        ? `${listed} is in progress. Quitting now cancels it; if you wait, ${app} quits by itself once it finishes.`
        : `${String(running.length)} operations are in progress: ${listed}. Quitting now cancels them; if you wait, ${app} quits by itself once they finish.`;
}

// invariant: a quit the owner chose to wait for stays asked while anything runs, and is handed to the shell once the
// invariant: window has seen the last of them end (plan amendment 162, LA-L4 finding 4); one asked while the window
// invariant: holds nothing running is never quit on its own, since nothing it holds can end.
function useWaited(running: number, quit: (() => void) | undefined): () => void {
    const [waiting, waited] = useState(false);
    useEffect(() => {
        if (waiting && running === 0) {
            waited(false);
            quit?.();
        }
    }, [waiting, running, quit]);
    return () => {
        waited(running > 0);
    };
}

/**
 * The question Quit Spwn asks while operations run (plan amendment 162: "quitting asks first, Wait or Cancel and
 * quit"): drawn each time the shell hears a quit that waits, naming what runs; Wait keeps the quit asked, and Spwn
 * quits by itself once the operations the window holds `running` end; leaving the question quits nothing; Cancel them
 * and quit is the owner's yes, which the shell hands to the engine's quit.
 */
export function Quitting({
    running: count,
    shell,
}: {
    readonly running: number;
    readonly shell: Shell;
}): ReactElement | undefined {
    const [running, asked] = useState<readonly string[] | undefined>(undefined);
    const app = useContext(Named);
    const { quit, quitting } = shell;
    useEffect(() => quitting?.(asked), [quitting]);
    const waits = useWaited(count, quit);
    if (running === undefined || quit === undefined) {
        return undefined;
    }
    const leave = (): void => {
        asked(undefined);
    };
    const wait = (): void => {
        asked(undefined);
        waits();
    };
    return (
        <Sheet
            actions={
                <>
                    <Button label={QUITTING.wait} press={wait} small={false} weight="plain" />
                    <Button
                        label={QUITTING.cancel}
                        press={() => {
                            asked(undefined);
                            quit();
                        }}
                        small={false}
                        weight="danger"
                    />
                </>
            }
            detail={quittingSaid(running, app)}
            leave={leave}
            title={named(QUITTING.title, app)}
        />
    );
}
