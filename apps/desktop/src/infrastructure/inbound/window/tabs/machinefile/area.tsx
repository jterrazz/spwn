import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Extra } from '../../../../../application/fleet/model.ts';
import { Icon } from '../../parts/icons.tsx';
import { Refusal } from '../../parts/refused.tsx';
import type { Pressed, Unfolded } from './pressed.ts';
import { SettingRow } from './rows.tsx';
import type { Area, Setting } from './seen.ts';
import { Act, VerbOf } from './verbs.tsx';

function Extras({
    extras,
    machine,
    pressed,
}: {
    readonly extras: readonly Extra[];
    readonly machine: string;
    readonly pressed: Pressed;
}): ReactElement {
    // invariant: Spwn removes what it left by the whole plan, never one by its name: such a row has no button.
    const left = extras.filter(({ plugin }) => plugin !== undefined);
    const byHand = extras.filter(({ plugin }) => plugin === undefined);
    return (
        <>
            {left.length === 0 ? null : (
                <div className="extra">
                    <span className="tx">
                        Left over, no longer in its Machinefile:{' '}
                        <b>{left.map(({ name }) => name).join(', ')}</b>
                    </span>
                </div>
            )}
            {byHand.map((extra) => (
                <div className="extra" key={extra.name}>
                    <span className="tx">
                        Also on this machine, not declared: <b>{extra.name}</b>{' '}
                        <span className="mono t3">{extra.have}</span>
                    </span>
                    <Act
                        call={{
                            inputs: { keep: extra.name, machines: [machine] },
                            name: 'machinefile.apply',
                        }}
                        className="btn sm ghost"
                        pressed={pressed}
                    >
                        Keep…
                    </Act>
                    <Act
                        call={{
                            inputs: { machines: [machine], remove: extra.name },
                            name: 'machinefile.apply',
                        }}
                        className="btn sm"
                        pressed={pressed}
                    >
                        Remove…
                    </Act>
                </div>
            ))}
        </>
    );
}

// value: what differs in an area, and the one update of every old app it holds.
function Action({
    area: { chosen, update },
    pressed,
}: {
    readonly area: Area;
    readonly pressed: Pressed;
}): null | ReactElement {
    const said = chosen === undefined ? null : <span className="t2 small">{chosen}</span>;
    return update === undefined ? (
        said
    ) : (
        <span className="acts">
            {said}
            <VerbOf pressed={pressed} verb={update} />
        </span>
    );
}

export function AreaOf({
    area,
    machine,
    pressed,
    unfolded,
}: {
    readonly area: Area;
    readonly machine: string;
    readonly pressed: Pressed;
    readonly unfolded: Unfolded;
}): ReactElement {
    const open = unfolded.areas.has(area.title);
    const row = (setting: Setting): ReactElement => (
        <SettingRow key={setting.key} pressed={pressed} setting={setting} unfolded={unfolded} />
    );
    const well = area.title === 'Programs' ? 'installed' : 'in order';
    return (
        <Section
            {...(area.chosen === undefined && area.update === undefined
                ? {}
                : { action: <Action area={area} pressed={pressed} /> })}
            title={area.title}
        >
            {area.title === 'Programs' ? <Refusal refused={pressed.refused} /> : null}
            {area.open.map(row)}
            {area.folded.length > 0 ? (
                <>
                    <button
                        aria-expanded={open}
                        className="later fold"
                        onClick={() => {
                            unfolded.toggle(`area:${area.title}`);
                        }}
                        type="button"
                    >
                        <Icon name={open ? 'down' : 'chev'} />
                        <span>{`${String(area.folded.length)} ${well}`}</span>
                        <span className="okg">
                            <Icon name="check" />
                        </span>
                    </button>
                    {open ? area.folded.map(row) : null}
                </>
            ) : null}
            <Extras extras={area.extras} machine={machine} pressed={pressed} />
        </Section>
    );
}
