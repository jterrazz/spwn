import type { ReactElement, ReactNode } from 'react';

import type { Call } from '../../../../../application/fleet/model.ts';
import { isBrief } from '../../parts/repair.tsx';
import { Worded } from '../../parts/worded.tsx';
import type { Pressed } from './pressed.ts';
import type { Verb } from './seen.ts';

export function Act({
    call,
    className,
    children,
    pressed,
}: {
    readonly call: Call;
    readonly children: ReactNode;
    readonly className: string;
    readonly pressed: Pressed;
}): ReactElement {
    const built = pressed.built(call);
    return (
        <button
            className={className}
            disabled={!built}
            onClick={() => {
                pressed.act(call);
            }}
            title={built ? undefined : 'Not built yet'}
            type="button"
        >
            {children}
        </button>
    );
}

function Pick({
    name,
    pressed,
}: {
    readonly name: string;
    readonly pressed: Pressed;
}): ReactElement {
    const on = pressed.picked(name);
    return (
        <div aria-label={name} className="seg" role="group">
            <button
                aria-pressed={on}
                onClick={() => {
                    pressed.pick(name, true);
                }}
                type="button"
            >
                Apply
            </button>
            <button
                aria-pressed={!on}
                onClick={() => {
                    pressed.pick(name, false);
                }}
                type="button"
            >
                Keep
            </button>
        </div>
    );
}

function Place({
    pressed,
    route,
    where,
}: {
    readonly pressed: Pressed;
    readonly route: string | undefined;
    readonly where: string;
}): ReactElement {
    // invariant: a place is a name, so a sentence of the engine is drawn as it is written, its command as a command.
    if (route === undefined && !isBrief(where)) {
        return (
            <span className="t3 small advice">
                <Worded said={where} />
            </span>
        );
    }
    return (
        <span className="t3 small">
            In{' '}
            {route === undefined ? (
                where
            ) : (
                <button
                    className="lnk"
                    onClick={() => {
                        pressed.go(route);
                    }}
                    type="button"
                >
                    {where}
                </button>
            )}
        </span>
    );
}

function Repair({
    pressed,
    verb,
}: {
    readonly pressed: Pressed;
    readonly verb: Extract<Verb, { kind: 'repair' }>;
}): ReactElement {
    return (
        <button
            className="btn sm"
            onClick={() => {
                pressed.repair(verb.repair);
            }}
            type="button"
        >
            {verb.label}
        </button>
    );
}

function Doing({
    verb: { busy, said },
}: {
    readonly verb: Extract<Verb, { kind: 'doing' }>;
}): ReactElement {
    return (
        <span className="ck" role="status">
            <i className="dot" data-tone={busy ? 'busy' : 'ok'} />
            <span className="w t2">{said}</span>
        </span>
    );
}

export function VerbOf({
    pressed,
    verb,
}: {
    readonly pressed: Pressed;
    readonly verb: Verb;
}): ReactElement {
    switch (verb.kind) {
        case 'unavailable': {
            return (
                <button className="btn sm" disabled title={verb.reason} type="button">
                    {verb.label}
                </button>
            );
        }
        case 'act': {
            return (
                <Act
                    call={verb.call}
                    className={verb.hover ? 'btn sm ghost hvb' : 'btn sm'}
                    pressed={pressed}
                >
                    {verb.label}
                </Act>
            );
        }
        case 'repair': {
            return <Repair pressed={pressed} verb={verb} />;
        }
        case 'doing': {
            return <Doing verb={verb} />;
        }
        case 'elsewhere': {
            return <span className="t3 small advice">{verb.said}</span>;
        }
        case 'pick': {
            return <Pick name={verb.name} pressed={pressed} />;
        }
        default: {
            return <Place pressed={pressed} route={verb.route} where={verb.where} />;
        }
    }
}
