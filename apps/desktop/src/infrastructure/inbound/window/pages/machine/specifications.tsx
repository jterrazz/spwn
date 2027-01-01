import type { ReactElement } from 'react';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { usePage } from '../../shell/context.tsx';
import type { Fact, Seat } from './machine.ts';

// invariant: a fact an answer gives a better name stays the same control, so the keyboard is never moved off it.
export const placeOf = (fact: Fact): string => (fact.kind === 'text' ? fact.text : fact.kind);

export function FactOf({ fact }: { readonly fact: Fact }): ReactElement {
    const { open } = usePage();
    if (fact.kind === 'text') {
        return <span>{fact.text}</span>;
    }
    const { route } = fact;
    const link =
        route === undefined ? (
            fact.label
        ) : (
            <button
                className="lnk"
                onClick={() => {
                    open(route);
                }}
                type="button"
            >
                {fact.label}
            </button>
        );
    if (fact.kind === 'made') {
        return (
            <span>
                made by {link}
                {fact.when === undefined ? null : ` on ${fact.when}`}
            </span>
        );
    }
    return fact.kind === 'on' ? <span>on {link}</span> : <>{link}</>;
}
export function Specifications({ facts, seat }: { facts: readonly Fact[]; seat: Seat }) {
    const host = seat.kind === 'device';
    const specs =
        seat.kind === 'machine' ? [servedOf(seat.machine.cpus), servedOf(seat.machine.memory)] : [];
    return (
        <div className="header-specs">
            {facts.map((fact) => (
                <div key={placeOf(fact)}>
                    <small>
                        {fact.kind === 'on'
                            ? 'Device'
                            : fact.kind === 'made'
                              ? 'Made by'
                              : fact.kind === 'link'
                                ? 'Machinefile'
                                : fact.text.startsWith('up ')
                                  ? 'Uptime'
                                  : fact.text.endsWith(' cores')
                                    ? 'CPU'
                                    : fact.text.endsWith('GB')
                                      ? 'Memory'
                                      : host
                                        ? 'Processor'
                                        : 'System'}
                    </small>
                    <FactOf
                        fact={
                            fact.kind === 'text'
                                ? { ...fact, text: fact.text.replace(/^up /u, '') }
                                : fact
                        }
                    />
                </div>
            ))}
            {specs[0] !== null && specs[0] !== undefined && (
                <div>
                    <small>CPU</small>
                    {specs[0]} cores
                </div>
            )}
            {specs[1] !== null && specs[1] !== undefined && (
                <div>
                    <small>Memory</small>
                    {specs[1]} GB
                </div>
            )}
        </div>
    );
}
