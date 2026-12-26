import { Dot, Section } from '@spwn/components/graphite';
import { useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type { Serving } from '../../../../../application/fleet/exposed.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { capital, hm } from '../../../../../application/fleet/said.ts';
import { InTerminal } from '../../parts/line.tsx';
import { useSwitches } from '../../parts/switches.ts';
import { Worded } from '../../parts/worded.tsx';
import { usePage } from '../../shell/context.tsx';
import { Exposed } from './exposed.tsx';
import { isLocal, notRead } from './here.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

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

function Kept({
    here,
    keeps,
}: {
    readonly here: Here;
    readonly keeps: NonNullable<ReturnType<typeof keepsIn>>;
}): ReactElement {
    const { id } = here.spot;
    return (
        <>
            <div className="row">
                <Dot tone={keeps.tone} />
                <div className="tx">
                    <span className="val">
                        <Worded said={keeps.says} />
                    </span>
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
        </>
    );
}

const keepsIn = (serving: Serving) => servedOf(serving.keeps);

// invariant: the hour is said only of a check that was asked.
function Server({
    here,
    serving,
}: {
    readonly here: Here;
    readonly serving: Serving;
}): ReactElement {
    const keeps = keepsIn(serving);
    return (
        <Section title="Server">
            {keeps === undefined ? null : <Kept here={here} keeps={keeps} />}
            <div className="row">
                <Dot tone={serving.tone} />
                <div className="tx">
                    <span className="val">{capital(serving.health)}</span>
                    {serving.tone === 'off' ? null : (
                        <span className="t3">{`Checked at ${hm(serving.checked)}`}</span>
                    )}
                </div>
            </div>
            {keeps !== undefined && isLocal(here) ? <AtLogin /> : null}
        </Section>
    );
}

export function Servers({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.servers(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what it serves')}>
            {(serving) =>
                serving.server ? <Server here={here} serving={serving} /> : <NoServer here={here} />
            }
        </Exposed>
    );
}
