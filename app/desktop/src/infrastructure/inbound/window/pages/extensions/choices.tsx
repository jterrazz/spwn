import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Choice } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import { OriginGlyph } from '../../tabs/extensions/why.tsx';
import { ReadNote } from '../journal/note.tsx';

function useChange(): (formed: Call) => void {
    const { ask, announce, begin, clock, fleet } = usePage();
    return (formed) => {
        begin(async () => {
            let call = formed;
            let question: string | undefined;
            for (;;) {
                const act = actOf(
                    call,
                    { devices: [], library: [], operations: [], now: clock() },
                    fleet.built,
                );
                const answer = await ask(question === undefined ? act : { ...act, body: question });
                if (answer === undefined || 'waits' in act.command) {
                    return;
                }
                const ran = await fleet.run(act.call, answer);
                if (ran.kind === 'done' || ran.seen === undefined) {
                    announce(ran.said);
                    return;
                }
                call = { ...formed, inputs: { ...formed.inputs, seen: ran.seen } };
                question = ran.said;
            }
        });
    };
}

function Editor({ choice }: { readonly choice: Choice }): ReactElement {
    const change = useChange();
    const [value, setValue] = useState('');
    const [scope, setScope] = useState('all');
    const shared = scope === 'shared';
    const place = shared ? 'This Mac' : scope;
    const inputs = { name: choice.name, for: place, ...(shared ? { with: 'machines' } : {}) };
    const current = choice.machines.find((row) => row.machine === place);
    const own = shared ? choice.shared : place === 'all' ? choice.all : current?.value;
    return (
        <>
            <div className="row">
                <select
                    aria-label="Level"
                    onChange={(event) => {
                        setScope(event.target.value);
                        setValue('');
                    }}
                    value={scope}
                >
                    <option value="all">All machines</option>
                    <option value="shared">This Mac and its machines</option>
                    {choice.machines.map((row) => (
                        <option key={row.machine}>{row.machine}</option>
                    ))}
                </select>
                <input
                    aria-label="New value"
                    onChange={(event) => {
                        setValue(event.target.value);
                    }}
                    placeholder={own ?? 'Not set'}
                    value={value}
                />
                <button
                    className="btn sm"
                    disabled={value === ''}
                    onClick={() => {
                        change({ name: 'settings.set', inputs: { ...inputs, value } });
                    }}
                    type="button"
                >
                    Set…
                </button>
                <button
                    className="btn sm"
                    disabled={own === undefined}
                    onClick={() => {
                        change({ name: 'settings.unset', inputs });
                    }}
                    type="button"
                >
                    Remove…
                </button>
            </div>
            <Reasons choice={choice} />
        </>
    );
}

export function Choices({ follow }: { readonly follow: Follow<readonly Choice[]> }): ReactElement {
    const read = useRead(follow);
    const [name, select] = useState('');
    const rows = read.kind === 'read' ? read.value : [];
    const choice = rows.find((row) => row.name === name) ?? rows[0];
    return (
        <Section title="Plugin settings">
            <ReadNote read={read} />
            {choice === undefined ? null : (
                <>
                    <div className="row">
                        <select
                            aria-label="Plugin setting"
                            onChange={(event) => {
                                select(event.target.value);
                            }}
                            value={choice.name}
                        >
                            {rows.map((row) => (
                                <option key={row.name}>{row.name}</option>
                            ))}
                        </select>
                    </div>
                    <Editor choice={choice} key={choice.name} />
                </>
            )}
        </Section>
    );
}
function Reasons({ choice }: { readonly choice: Choice }): ReactElement {
    const change = useChange();
    return (
        <details>
            <summary>Why these values?</summary>
            {choice.machines.map((row) => (
                <div className="row" key={row.machine}>
                    <span>
                        {row.machine} ·{' '}
                        {row.unknown
                            ? 'Inspection failed'
                            : `${row.resolved ?? 'Not set'} · ${row.from}`}
                    </span>
                    {row.unknown ? null : (
                        <OriginGlyph
                            glyph="stack"
                            said={`Why this value on ${row.machine}`}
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
                    )}
                    {row.pending ? (
                        <button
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
