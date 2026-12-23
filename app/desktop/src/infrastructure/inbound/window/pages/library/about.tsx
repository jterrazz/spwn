import { Dot, Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { areasOf, declaredOf } from './declared.ts';
import type { Kind } from './declared.ts';
import type { Opened } from './opened.ts';
import { fitOf, specOf } from './placed.ts';
import { planOf } from './planned.ts';
import { freeTags, sectorOf } from './shelved.ts';

function Proof({ entry }: { readonly entry: LibraryEntry }): ReactNode {
    const [proof, licence] = [servedOf(entry.proof), servedOf(entry.licence)];
    if (proof === 'proven') {
        return (
            <span className="proof">
                <Dot tone="ok" />
                <span>{`Proven: a real spawn passes every check${licence === undefined ? '' : `. Its full promise needs ${licence.toLowerCase()}`}.`}</span>
            </span>
        );
    }
    if (proof === 'preview') {
        return (
            <span className="proof">
                <span className="chip pv">Preview</span>
                <span>{`Not proven by a real spawn yet${licence === undefined ? '' : `; it needs ${licence.toLowerCase()}`}.`}</span>
            </span>
        );
    }
    return null;
}

export function Meta({
    entry,
    open,
}: {
    readonly entry: LibraryEntry;
    readonly open: (route: Route) => void;
}): ReactNode {
    const [sector, tags] = [sectorOf(entry), freeTags(entry)];
    const proof = servedOf(entry.proof);
    const proved = proof === 'proven' || proof === 'preview';
    if (!proved && sector === undefined && tags.length === 0) {
        return null;
    }
    return (
        <div className="mfmeta">
            {proved ? <Proof entry={entry} /> : null}
            {sector === undefined && tags.length === 0 ? null : (
                <span className="tags">
                    {sector === undefined ? null : (
                        <button
                            className="chip solid"
                            onClick={() => {
                                open({ page: 'library', query: { sector } });
                            }}
                            type="button"
                        >
                            {sector}
                        </button>
                    )}
                    {tags.map((tag) => (
                        <button
                            className="tag"
                            key={tag}
                            onClick={() => {
                                open({ page: 'library', query: { tag } });
                            }}
                            type="button"
                        >
                            {tag}
                        </button>
                    ))}
                </span>
            )}
        </div>
    );
}

function Line({
    icon,
    children,
}: {
    readonly children: ReactNode;
    readonly icon: IconName;
}): ReactElement {
    return (
        <div className="row">
            <Icon name={icon} />
            <div className="tx">
                <span className="val">{children}</span>
            </div>
        </div>
    );
}

// invariant: a section with nothing read says what is missing in words, never a lone dash.
export const Unsaid = ({ said }: { readonly said: string }): ReactElement => (
    <div className="row">
        <span className="t3">{said}</span>
    </div>
);

export function What({
    entry,
    kind,
}: {
    readonly entry: LibraryEntry;
    readonly kind: Kind;
}): ReactElement {
    const [programs, accounts, folders, guardrails] = [
        servedOf(entry.programs),
        servedOf(entry.accounts),
        servedOf(entry.folders),
        servedOf(entry.guardrails),
    ];
    const lines = [
        programs !== undefined && programs.length > 0 ? (
            <Line icon="cube" key="apps">
                <b className="w5">Apps</b>{' '}
                <span className="t2">{programs.map(([name]) => name).join(', ')}</span>
            </Line>
        ) : null,
        accounts !== undefined && accounts.length > 0 ? (
            <Line icon="key" key="accounts">
                <b className="w5">Accounts</b>{' '}
                <span className="t2">{accounts.map(([, name]) => name).join(', ')}</span>
            </Line>
        ) : null,
        folders !== undefined && folders.length > 0 ? (
            <Line icon="file" key="folders">
                <b className="w5">Folders</b> <span className="mono t2">{folders.join('  ')}</span>
            </Line>
        ) : null,
        guardrails !== undefined && guardrails.length > 0 ? (
            <Line icon="lock" key="guardrails">
                <b className="w5">Guardrails</b>{' '}
                <span className="t2">
                    {guardrails.map((one) => (
                        <span className="guard" key={one}>
                            {one}
                        </span>
                    ))}
                </span>
            </Line>
        ) : null,
    ].filter((line) => line !== null);
    return (
        <Section description={specOf(entry, kind)} title="What the agent gets">
            {lines.length > 0 ? (
                lines
            ) : (
                <Unsaid said="Spwn does not read what this Machinefile installs yet." />
            )}
        </Section>
    );
}

export function Plan({ every, kind }: { readonly every: Opened; readonly kind: Kind }): ReactNode {
    if (kind === 'device') {
        return null;
    }
    const fit = fitOf(every.entry, every.devices, every.operations, kind);
    const on = fit.kind === 'fits' ? fit.on : every.devices[0];
    const lines = on === undefined ? undefined : planOf(every.entry, on, every.source);
    const said =
        fit.kind === 'fits'
            ? `Fits on ${fit.on.name}`
            : fit.kind === 'needs'
              ? 'No device has room for it now'
              : undefined;
    return (
        <Section description={said} title="The plan">
            {lines === undefined ? (
                <Unsaid
                    said={
                        on === undefined
                            ? 'No device answers, so there is no plan to show.'
                            : 'Spwn does not read what this Machinefile asks of a machine yet.'
                    }
                />
            ) : (
                <div className="plan">
                    {lines.map((line) => (
                        <details key={line.title}>
                            <summary>
                                <Icon name="chev" />
                                {line.title}
                            </summary>
                            <ul>
                                {line.items.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        </details>
                    ))}
                </div>
            )}
        </Section>
    );
}

export function Checks({
    entry,
    kind,
    source,
}: {
    readonly entry: LibraryEntry;
    readonly kind: Kind;
    readonly source: Fleet['source'];
}): ReactElement {
    const declared = declaredOf(entry, kind, source);
    return (
        <Section title="What it checks">
            {declared === undefined ? (
                <Unsaid said="Spwn does not read what this Machinefile checks yet." />
            ) : (
                areasOf(declared).map(([area, names]) => (
                    <div className="row" key={area}>
                        <b className="area">{area}</b>
                        <span className="t2 names">{names.join(' · ')}</span>
                    </div>
                ))
            )}
        </Section>
    );
}
