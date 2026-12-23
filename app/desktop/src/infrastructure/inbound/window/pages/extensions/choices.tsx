import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Choice } from '../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { Icon } from '../../parts/icons.tsx';
import { useRead } from '../../shell/context.tsx';
import { OriginGlyph } from '../../tabs/extensions/why.tsx';
import { ReadNote } from '../journal/note.tsx';
import { Form, titleOf, useChange } from './change.tsx';

type Placed = Choice['machines'][number];

const heldBy = (row: Placed): string =>
    row.unknown ? 'Could not be read' : (row.resolved ?? 'Not set');

// value: a setting worth a row: one with a value somewhere, one a machine did not say, or one still to apply.
const isShown = (choice: Choice): boolean =>
    choice.all !== undefined ||
    choice.shared !== undefined ||
    choice.machines.some((row) => row.resolved !== undefined || row.unknown || row.pending);

function heldIn(choice: Choice): string {
    const values = [...new Set(choice.machines.map(heldBy))];
    return values.length > 2
        ? 'Differs by machine'
        : values.join(' · ') || (choice.shared ?? choice.all ?? 'Not set');
}

// invariant: the page shows what is set; the form is rare, so it stays folded, and open once a person opened it.
export function Choices({
    follow,
}: {
    readonly follow: Follow<readonly Choice[]>;
}): null | ReactElement {
    const read = useRead(follow);
    const [open, setOpen] = useState(false);
    const rows = read.kind === 'read' ? read.value : [];
    if (read.kind === 'read' && rows.length === 0) {
        return null;
    }
    const shown = rows.filter(isShown);
    return (
        <Section title="Plugin settings">
            {read.kind === 'waiting' ? (
                <div aria-busy="true" className="bones" />
            ) : (
                <ReadNote read={read} />
            )}
            {rows.length > 0 && shown.length === 0 ? (
                <div className="row t3">Nothing is set yet.</div>
            ) : null}
            {shown.map((choice) => (
                <Held choice={choice} key={choice.name} />
            ))}
            {rows.length === 0 ? null : (
                <details
                    className="held"
                    onToggle={(event) => {
                        setOpen(event.currentTarget.open);
                    }}
                    open={open}
                >
                    <summary className="row t3">Change a setting…</summary>
                    <Form rows={rows} />
                </details>
            )}
        </Section>
    );
}

// value: the level a value comes from, as a person names it; a value no level sets comes from none of them.
const FROM: Readonly<Record<string, string>> = {
    all: 'From All machines',
    'device-with': 'From This Mac and its machines',
    machine: 'Changed here',
};

function Origin({
    choice,
    row,
}: {
    readonly choice: Choice;
    readonly row: Placed;
}): null | ReactElement {
    const said = FROM[row.from];
    return row.unknown || said === undefined ? null : (
        <OriginGlyph
            glyph={row.from === 'machine' ? 'pen' : 'stack'}
            of={row.machine}
            said={said}
            why={{
                kind: 'levels',
                chain: [
                    { name: 'All machines', value: choice.all },
                    { name: 'This Mac and its machines', value: choice.shared },
                    { name: row.machine, value: row.value },
                ],
                winner: ['all', 'device-with', 'machine'].indexOf(row.from),
            }}
        />
    );
}

function Held({ choice }: { readonly choice: Choice }): ReactElement {
    const change = useChange();
    return (
        <details className="held">
            <summary className="row">
                <span className="tx">
                    <b>{titleOf(choice.name)}</b>
                </span>
                <span className="now">{heldIn(choice)}</span>
                <span className="chv">
                    <Icon name="chev" />
                </span>
            </summary>
            <code className="key">{choice.name}</code>
            {choice.machines.map((row) => (
                <div className="row" key={row.machine}>
                    <div className="tx">
                        <b>{row.machine}</b>
                        <span>{heldBy(row)}</span>
                    </div>
                    <Origin choice={choice} row={row} />
                    {row.pending ? (
                        <button
                            aria-label={`Refresh… ${row.machine}`}
                            className="btn sm"
                            onClick={() => {
                                change({
                                    name: 'settings.refresh',
                                    inputs: { machine: row.machine, name: choice.name },
                                });
                            }}
                            type="button"
                        >
                            Refresh…
                        </button>
                    ) : null}
                </div>
            ))}
        </details>
    );
}
