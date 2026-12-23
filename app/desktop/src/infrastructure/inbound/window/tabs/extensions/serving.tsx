import { Dot, Section } from '@spwn/components/graphite';
import { useId, useMemo, useState } from 'react';
import type { CSSProperties, ReactElement } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type { Serving } from '../../../../../application/fleet/exposed.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { hm } from '../../../../../application/fleet/said.ts';
import { InTerminal } from '../../parts/line.tsx';
import { useSwitches } from '../../parts/switches.ts';
import { usePage } from '../../shell/context.tsx';
import { DASH, Exposed } from './exposed.tsx';
import { capital, isLocal, notRead } from './here.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

// value: the spans of the three figures of a server at the three widths, as the demo packs three widgets of four
// value: columns (p-machine.js `wSpans`): a third each in the window, two then one on a medium page and on a phone.
const SPANS: readonly (CSSProperties & Record<'--w' | '--wm' | '--wp', number>)[] = [6, 6, 12].map(
    (wide) => ({ '--w': 4, '--wm': wide, '--wp': wide }),
);

function Figures({
    here,
    serving,
}: {
    readonly here: Here;
    readonly serving: Serving;
}): ReactElement {
    const [uptime, answersIn] = [servedOf(serving.uptime), servedOf(serving.answersIn)];
    const figures: readonly (readonly [string, string, string, string])[] = [
        [
            'Uptime',
            uptime === undefined ? DASH : String(uptime),
            uptime === undefined ? '' : '%',
            uptime === undefined ? '' : 'over 30 days',
        ],
        [
            'Answers in',
            answersIn === undefined ? DASH : String(answersIn),
            answersIn === undefined ? '' : 'ms',
            '',
        ],
        ['Last check', hm(serving.checked), '', here.resolved?.value ?? capital(serving.health)],
    ];
    return (
        <div className="wgrid">
            {figures.map(([title, figure, unit, line], at) => (
                <section className="wg fw" key={title} style={SPANS[at]}>
                    <div className="wgh">
                        <b>{title}</b>
                    </div>
                    <div className={figure === DASH ? 'fig none' : 'fig'}>
                        {figure}
                        {unit === '' ? null : <small>{unit}</small>}
                    </div>
                    {line === '' ? null : <div className="mt said">{line}</div>}
                </section>
            ))}
        </div>
    );
}

function NoServer({ here }: { readonly here: Here }): ReactElement {
    const { id, name } = here.spot;
    return (
        <Section pad title="Server">
            <div className="fig" style={{ font: 'var(--f-verdict)' }}>
                {`${name} is not a server`}
            </div>
            <p className="t2">Make it one to have Spwn start it again when it stops by itself.</p>
            <Offer call={{ inputs: { machine: id }, name: 'servers.enable' }} here={here}>
                Make it a server…
            </Offer>
            <InTerminal line={lineAt('servers enable --on {place} --confirm {place}', id)} />
        </Section>
    );
}

// invariant: a server comes back only while Spwn is open, so where macOS does not open it at login the page says so,
// invariant: with the switch right there, for a server of this device alone, whose login item it is; it stays once
// invariant: pressed, and is not drawn while what macOS holds is not read.
function AtLogin(): null | ReactElement {
    const { announce, begin, fleet, shell } = usePage();
    const login = useSwitches(shell, announce, begin, fleet.source === 'engine');
    const [pressed, press] = useState(false);
    const id = useId();
    const on = login.on('login');
    if (shell?.login === undefined || login.unread('login') !== undefined || (on && !pressed)) {
        return null;
    }
    return (
        <div className="row">
            <div className="tx">
                <span className="val" id={id}>
                    Open at login
                </span>
                <span className="t3">
                    {on
                        ? 'Servers come back after this Mac restarts, once you log in.'
                        : 'Servers come back only while Spwn is open, and it does not open by itself.'}
                </span>
            </div>
            <button
                aria-checked={on}
                aria-labelledby={id}
                className="swt"
                data-testid="open-at-login"
                onClick={() => {
                    press(true);
                    login.flip('login');
                }}
                role="switch"
                type="button"
            />
        </div>
    );
}

function Keeping({
    here,
    serving,
}: {
    readonly here: Here;
    readonly serving: Serving;
}): null | ReactElement {
    const keeps = servedOf(serving.keeps);
    const { id } = here.spot;
    return keeps === undefined ? null : (
        <Section title="Kept running">
            <div className="row">
                <Dot tone={keeps.tone} />
                <div className="tx">
                    <span className="val">{keeps.says}</span>
                </div>
                {keeps.waits === true ? (
                    <Offer
                        call={{ inputs: { machine: id }, name: 'servers.enable' }}
                        here={here}
                        row
                    >
                        Keep it running…
                    </Offer>
                ) : null}
            </div>
            {keeps.waits === true ? (
                <div className="row">
                    <InTerminal
                        line={lineAt('servers enable --on {place} --confirm {place}', id)}
                    />
                </div>
            ) : null}
            {isLocal(here) ? <AtLogin /> : null}
        </Section>
    );
}

export function Servers({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.servers(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what it serves')}>
            {(serving) =>
                serving.server ? (
                    <>
                        <Figures here={here} serving={serving} />
                        <Keeping here={here} serving={serving} />
                    </>
                ) : (
                    <NoServer here={here} />
                )
            }
        </Exposed>
    );
}
