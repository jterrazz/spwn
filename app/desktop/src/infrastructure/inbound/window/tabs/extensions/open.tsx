import { Dot, Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type { Opened, Shared } from '../../../../../application/fleet/exposed.ts';
import { CommandLine } from '../../parts/line.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

// invariant: a share another machine carries is stopped by the engine from this one, like any other.
export function Stop({ here, port }: { readonly here: Here; readonly port: number }): ReactElement {
    return (
        <Offer
            call={{ inputs: { on: here.spot.id, port: String(port) }, name: 'ports.unshare' }}
            here={here}
            row
        >
            Stop sharing…
        </Offer>
    );
}

// value: who reaches a port shared with anyone, as the read says it.
export const ANYONE = 'the internet';

function OpenRow({
    children,
    said,
    stop,
    where,
}: {
    readonly children: ReactNode;
    readonly said: string;
    readonly stop?: ReactElement;
    readonly where: string;
}): ReactElement {
    return (
        <>
            <div className="row two">
                <Dot tone="warn" />
                <div className="tx">
                    <span className="val">{said}</span>
                    <span className="t3">{where}</span>
                </div>
                {stop}
            </div>
            <div className="row open-more">
                <details>
                    <summary className="disc">Details</summary>
                    {children}
                </details>
            </div>
        </>
    );
}

// invariant: a port anyone may reach stands first, whether or not anything listens on it: Spwn is told of one opened
// invariant: outside it and does not look, so the page says where to close it and never that it is closed.
export function Open({
    here,
    open,
    shares,
}: {
    readonly here: Here;
    readonly open: readonly Opened[];
    readonly shares: readonly Shared[];
}): null | ReactElement {
    if (open.length + shares.length === 0) {
        return null;
    }
    const wide = shares.length > 0 || open.some((one) => one.wide);
    return (
        <Section title={wide ? 'Open to the internet' : 'Open to other people'}>
            {shares.map((one) => (
                <OpenRow
                    key={`share ${one.port}`}
                    said="Anyone on the internet can reach it"
                    stop={<Stop here={here} port={one.port} />}
                    where={`Port ${one.port}, shared by Spwn${one.through === undefined ? '' : ` through ${one.through}`}.`}
                >
                    <p className="mono">{one.link}</p>
                </OpenRow>
            ))}
            {open.map((one) => (
                <OpenRow
                    key={`open ${one.port} ${one.by}`}
                    said={
                        one.wide
                            ? 'Anyone on the internet can reach it'
                            : 'Anyone on its network can reach it, and maybe the internet'
                    }
                    where={`Port ${one.port}, opened ${one.wide ? 'by' : 'on'} ${one.by} outside Spwn. Close it there.`}
                >
                    {one.url === undefined ? null : <p className="mono">{one.url}</p>}
                    <p className="t3">
                        Spwn does not check whether anything answers there. Once it is closed, take
                        it off this list in a terminal.
                    </p>
                    <CommandLine
                        line={lineAt(`ports undeclare ${one.port} --on {place}`, here.spot.id)}
                    />
                </OpenRow>
            ))}
        </Section>
    );
}
