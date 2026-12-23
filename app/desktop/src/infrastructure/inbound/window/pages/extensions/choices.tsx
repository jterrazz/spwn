import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Choice } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import type { SettingLevel } from '../../../../../application/fleet/scope.ts';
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

function selectedLevel(selected: string): SettingLevel {
    return selected === 'all' || selected === 'shared'
        ? { kind: selected }
        : { kind: 'machine', machine: selected.slice('machine:'.length) };
}

function valueAt(choice: Choice, level: SettingLevel) {
    return level.kind === 'shared'
        ? choice.shared
        : level.kind === 'all'
          ? choice.all
          : choice.machines.find((row) => row.machine === level.machine)?.value;
}

function Editor({ choice }: { readonly choice: Choice }): ReactElement {
    const change = useChange();
    const [value, setValue] = useState('');
    const [level, setLevel] = useState<SettingLevel>({ kind: 'all' });
    const scope = level.kind === 'machine' ? `machine:${level.machine}` : level.kind;
    const inputs = { name: choice.name };
    const own = valueAt(choice, level);
    return (
        <>
            <div className="row">
                <select
                    aria-label="Level"
                    onChange={(event) => {
                        setLevel(selectedLevel(event.target.value));
                        setValue('');
                    }}
                    value={scope}
                >
                    <option value="all">All machines</option>
                    <option value="shared">This Mac and its machines</option>
                    {choice.machines.map((row) => (
                        <option key={row.machine} value={`machine:${row.machine}`}>
                            {row.machine}
                        </option>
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
                        change({ name: 'settings.set', level, inputs: { ...inputs, value } });
                    }}
                    type="button"
                >
                    Set…
                </button>
                <button
                    className="btn sm"
                    disabled={own === undefined}
                    onClick={() => {
                        change({ name: 'settings.unset', level, inputs });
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

export function Choices({
    follow,
}: {
    readonly follow: Follow<readonly Choice[]>;
}): null | ReactElement {
    const read = useRead(follow);
    const [name, select] = useState('');
    const rows = read.kind === 'read' ? read.value : [];
    if (read.kind === 'read' && rows.length === 0) {
        return null;
    }
    const choice = rows.find((row) => row.name === name) ?? rows[0];
    return (
        <Section title="Plugin settings">
            {read.kind === 'waiting' ? (
                <div aria-busy="true" className="bones" />
            ) : (
                <ReadNote read={read} />
            )}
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

// value: the level a value comes from, as a person names it.
const FROM: Readonly<Record<string, string>> = {
    all: 'From All machines',
    'device-with': 'From This Mac and its machines',
    machine: 'Changed here',
};

function Reasons({ choice }: { readonly choice: Choice }): ReactElement {
    const change = useChange();
    return (
        <details>
            <summary>Why these values?</summary>
            {choice.machines.map((row) => (
                <div className="row" key={row.machine}>
                    <div className="tx">
                        <b>{row.machine}</b>
                        <span>
                            {row.unknown ? 'Could not be read' : (row.resolved ?? 'Not set')}
                        </span>
                    </div>
                    {row.unknown ? null : (
                        <OriginGlyph
                            glyph={row.from === 'machine' ? 'pen' : 'stack'}
                            said={FROM[row.from] ?? row.from}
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
