import { useState } from 'react';
import type { ReactElement } from 'react';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Choice } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { SettingLevel } from '../../../../../application/fleet/scope.ts';
import { looksSecret, settingNamed } from '../../../../../application/fleet/titled.ts';
import { AS_TYPED } from '../../parts/typed.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import { useNamed } from '../../shell/named.ts';

export function useChange(): (formed: Call) => void {
    const { ask, announce, begin, clock, fleet } = usePage();
    const read = useRead(fleet.devices);
    const devices = read.kind === 'read' ? read.value : [];
    return (formed) => {
        begin(async () => {
            let call = formed;
            let question: string | undefined;
            for (;;) {
                const act = actOf(
                    call,
                    { devices, library: [], operations: [], now: clock() },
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

function Level({
    choice,
    level,
    pick,
}: {
    readonly choice: Choice;
    readonly level: SettingLevel;
    readonly pick: (level: SettingLevel) => void;
}): ReactElement {
    const named = useNamed();
    return (
        <select
            aria-label="Level"
            onChange={(event) => {
                pick(selectedLevel(event.target.value));
            }}
            value={level.kind === 'machine' ? `machine:${level.machine}` : level.kind}
        >
            <option value="all">All machines</option>
            <option value="shared">This Mac and its machines</option>
            {choice.machines.map((row) => (
                <option key={row.machine} value={`machine:${row.machine}`}>
                    {named(row.machine)}
                </option>
            ))}
        </select>
    );
}

function Editor({ choice }: { readonly choice: Choice }): ReactElement {
    const change = useChange();
    const [value, setValue] = useState('');
    const [level, setLevel] = useState<SettingLevel>({ kind: 'all' });
    const inputs = { name: choice.name };
    const own = valueAt(choice, level);
    return (
        <>
            <Level
                choice={choice}
                level={level}
                pick={(picked) => {
                    setLevel(picked);
                    setValue('');
                }}
            />
            <input
                {...AS_TYPED}
                aria-label="New value"
                onChange={(event) => {
                    setValue(event.target.value);
                }}
                placeholder={
                    own !== undefined && looksSecret(choice.name, own)
                        ? 'Hidden'
                        : (own ?? 'Not set')
                }
                value={value}
            />
            <button
                className="btn"
                disabled={value === ''}
                onClick={() => {
                    change({ name: 'settings.set', level, inputs: { ...inputs, value } });
                }}
                type="button"
            >
                Set…
            </button>
            <button
                className="btn"
                disabled={own === undefined}
                onClick={() => {
                    change({ name: 'settings.unset', level, inputs });
                }}
                type="button"
            >
                Remove…
            </button>
        </>
    );
}

export function Form({ rows }: { readonly rows: readonly Choice[] }): null | ReactElement {
    const [name, select] = useState('');
    const choice = rows.find((row) => row.name === name) ?? rows[0];
    return choice === undefined ? null : (
        <div className="change">
            <select
                aria-label="Plugin setting"
                onChange={(event) => {
                    select(event.target.value);
                }}
                value={choice.name}
            >
                {rows.map((row) => (
                    <option key={row.name} value={row.name}>
                        {settingNamed(
                            row.name,
                            rows.map((one) => one.name),
                        )}
                    </option>
                ))}
            </select>
            <Editor choice={choice} key={choice.name} />
        </div>
    );
}
