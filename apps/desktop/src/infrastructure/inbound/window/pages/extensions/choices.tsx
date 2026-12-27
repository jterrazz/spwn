import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Choice } from '../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/said.ts';
import { looksSecret, settingNamed } from '../../../../../application/fleet/titled.ts';
import { Icon } from '../../parts/icons.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { useNamed } from '../../shell/named.ts';
import { OriginGlyph } from '../../tabs/extensions/why.tsx';
import { ReadNote } from '../journal/note.tsx';
import { Form, useChange } from './change.tsx';

type Placed = Choice['machines'][number];

const heldBy = (row: Placed): string =>
    row.unknown ? 'Could not be read' : (row.resolved ?? 'Not set');

// value: a setting worth a row: one with a value somewhere, one a machine did not say, or one still to apply.
const isShown = (choice: Choice): boolean =>
    choice.all !== undefined ||
    choice.shared !== undefined ||
    choice.machines.some((row) => row.resolved !== undefined || row.unknown || row.pending);

// value: what a folded setting says: a value that looks like a secret waits for the person who unfolds it.
function heldIn(choice: Choice): string {
    const veiled = (value: string): string => (looksSecret(choice.name, value) ? 'Hidden' : value);
    const values = new Map(
        choice.machines.map((row) => [
            heldBy(row),
            row.unknown || row.resolved === undefined ? heldBy(row) : veiled(row.resolved),
        ]),
    );
    if (values.size > 2) {
        return 'Differs by machine';
    }
    const set = choice.shared ?? choice.all;
    return (
        [...new Set(values.values())].join(' · ') || (set === undefined ? 'Not set' : veiled(set))
    );
}

// invariant: the page shows what is set; the form is rare, so it stays folded, and open once a person opened it.
export function Choices({
    follow,
}: {
    readonly follow: Follow<readonly Choice[]>;
}): null | ReactElement {
    const { clock } = usePage();
    const read = useRead(follow);
    const [open, setOpen] = useState(false);
    const dated = stampOf(read, clock());
    const rows = read.kind === 'read' ? read.value : [];
    if (read.kind === 'read' && rows.length === 0) {
        return null;
    }
    const shown = rows.filter(isShown);
    return (
        <Section
            action={dated === undefined ? undefined : <span className="mono t3">{dated}</span>}
            title="Plugin settings"
        >
            {read.kind === 'waiting' ? (
                <div aria-busy="true" className="bones" />
            ) : (
                <ReadNote read={read} />
            )}
            {rows.length > 0 && shown.length === 0 ? (
                <div className="row t3">Nothing is set yet.</div>
            ) : null}
            {shown.map((choice) => (
                <Held
                    choice={choice}
                    key={choice.name}
                    title={settingNamed(
                        choice.name,
                        rows.map((one) => one.name),
                    )}
                />
            ))}
            {rows.length === 0 ? null : (
                <details
                    className="choice"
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
    const name = useNamed()(row.machine);
    const said = FROM[row.from];
    return row.unknown || said === undefined ? null : (
        <OriginGlyph
            glyph={row.from === 'machine' ? 'pen' : 'stack'}
            of={name}
            said={said}
            why={{
                kind: 'levels',
                chain: [
                    { name: 'All machines', value: choice.all },
                    { name: 'This Mac and its machines', value: choice.shared },
                    { name, value: row.value },
                ],
                winner: ['all', 'device-with', 'machine'].indexOf(row.from),
            }}
        />
    );
}

function Held({
    choice,
    title,
}: {
    readonly choice: Choice;
    readonly title: string;
}): ReactElement {
    const change = useChange();
    const named = useNamed();
    return (
        <details className="choice">
            <summary className="row">
                <span className="tx">
                    <b>{title}</b>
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
                        <b>{named(row.machine)}</b>
                        <span>{heldBy(row)}</span>
                    </div>
                    <Origin choice={choice} row={row} />
                    {row.pending ? (
                        <button
                            aria-label={`Refresh… ${named(row.machine)}`}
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
