import { Section } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ComponentType, CSSProperties, ReactElement } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type { Secret, Serving } from '../../../../../application/fleet/exposed.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { hm } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { InTerminal } from '../../parts/line.tsx';
import { Awake } from './devices.tsx';
import { DASH, Exposed } from './exposed.tsx';
import { capital, notRead } from './here.tsx';
import type { Here } from './here.tsx';
import { Jobs } from './jobs.tsx';
import { Network } from './network.tsx';
import { Offer } from './offer.tsx';
import { SignedIn } from './signed.tsx';
import { Storage } from './storage.tsx';
import { Usage } from './usage.tsx';

// invariant: a place whose setting says it signs in to nothing draws no account, and asks for none.
function Accounts({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.accounts(here.spot.id), [fleet, here.spot.id]);
    const [asked, setAsked] = useState(0);
    const none = /^None: (?<why>.+)$/u.exec(here.resolved?.value ?? '')?.groups?.why;
    if (none !== undefined) {
        return (
            <Section title="Sign-ins">
                <div className="empty">{`No account: ${none}.`}</div>
            </Section>
        );
    }
    return (
        <>
            <Exposed
                asked={asked}
                follow={follow}
                unserved={notRead(here, 'the accounts signed in on it')}
            >
                {(accounts, busy) => (
                    <SignedIn
                        accounts={accounts}
                        again={{
                            busy,
                            lost: false,
                            run: () => {
                                setAsked((times) => times + 1);
                            },
                        }}
                        here={here}
                    />
                )}
            </Exposed>
            <Vault here={here} key={here.spot.id} />
        </>
    );
}
function Vault({ here }: { readonly here: Here }): ReactElement {
    const [shown, show] = useState(false);
    return (
        <div className="vault-access">
            <button
                aria-expanded={shown}
                className="disc"
                onClick={() => {
                    show(!shown);
                }}
                type="button"
            >
                Vault approvals
            </button>
            {shown ? <Passwords here={here} /> : null}
        </div>
    );
}

// value: the glyph before a row, as the demo draws it (p-machine.js `rowIc`): 16 px, in the third text colour.
const ROW_ICON: CSSProperties = { color: 'var(--t3)', display: 'flex', flex: 'none', width: 16 };

// invariant: a secret is drawn by its name and what it is for, or its kind when no call says what it is for, then what
// invariant: the engine read of its copy in the machine; nothing
// invariant: else of it is drawn, and the window holds nothing else of it.
function Readable({ secrets }: { readonly secrets: readonly Secret[] }): ReactElement {
    return (
        <Section title="Vault entries">
            <div className="empty">
                An approved machine is given these at each start, in memory only.
            </div>
            {secrets.length === 0 ? <div className="empty">No vault entries listed.</div> : null}
            {secrets.map((one) => (
                <div className="row" key={one.name}>
                    <span style={ROW_ICON}>
                        <Icon name="lock" />
                    </span>
                    <div className="tx">
                        <span className="val">{one.name}</span>
                    </div>
                    <span className="t3 copy">
                        {[servedOf(one.purpose) ?? one.kind, one.held]
                            .filter((said) => said !== undefined)
                            .join(' · ')}
                    </span>
                </div>
            ))}
        </Section>
    );
}

function Passwords({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.passwords(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what you approved it for in the vault')}>
            {(secrets) => <Readable secrets={secrets} />}
        </Exposed>
    );
}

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
            <p className="t2">Make it one to see here whether it answers.</p>
            <Offer call={{ inputs: { machine: id }, name: 'servers.enable' }} here={here}>
                Make it a server…
            </Offer>
            <InTerminal line={lineAt('servers enable --on {place} --confirm {place}', id)} />
        </Section>
    );
}

function Servers({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.servers(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what it serves')}>
            {(serving) =>
                serving.server ? (
                    <Figures here={here} serving={serving} />
                ) : (
                    <NoServer here={here} />
                )
            }
        </Exposed>
    );
}

// value: what each extension exposes on its tab, by its id.
const BODIES: Readonly<Record<string, ComponentType<{ readonly here: Here }>>> = {
    accounts: Accounts,
    automations: Jobs,
    awake: Awake,
    network: Network,
    passwords: Passwords,
    servers: Servers,
    storage: Storage,
    usage: Usage,
};

export function bodyOf(id: string) {
    return Object.hasOwn(BODIES, id) ? BODIES[id] : undefined;
}
