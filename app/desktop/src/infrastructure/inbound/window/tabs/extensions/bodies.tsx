import { Dot, Section, ShareBar } from '@spwn/components/graphite';
import type { Slot } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ComponentType, CSSProperties, ReactElement } from 'react';

import type {
    Account,
    Storage as Held,
    Secret,
    Serving,
} from '../../../../../application/fleet/exposed.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb, hm } from '../../../../../application/fleet/said.ts';
import { latest, loadState } from '../../parts/activity.ts';
import { Icon } from '../../parts/icons.tsx';
import { Reading } from '../../parts/number.tsx';
import { usePage, useReading } from '../../shell/context.tsx';
import { Awake, Virtual } from './devices.tsx';
import { DASH, Exposed } from './exposed.tsx';
import { powerOf, Unserved } from './here.tsx';
import type { Here } from './here.tsx';
import { Jobs } from './jobs.tsx';
import { Network } from './network.tsx';
import { Usage } from './usage.tsx';

const notRead = (here: Here, word: string): string =>
    `Spwn could not read ${word} on ${here.spot.name}.`;

const SLOTS: readonly Slot[] = ['k1', 'k2', 'k3', 'k4'];

function Disk({ storage }: { readonly storage: Held }): ReactElement {
    const parts = [
        ...storage.parts.map((one, at) => ({ ...one, slot: SLOTS[at % SLOTS.length] ?? 'rest' })),
        ...(storage.rest === undefined ? [] : [{ ...storage.rest, slot: 'rest' as const }]),
    ];
    return (
        <Section description={`${gb(storage.total)} in all`} pad title="What its disk holds">
            <ShareBar
                parts={parts.map((one) => ({
                    name: `${one.name}: ${gb(one.size)}`,
                    share: one.size / storage.total,
                    slot: one.slot,
                }))}
                size="big"
            />
            <div className="legend">
                {parts.map((one) => (
                    <span key={one.name}>
                        <i style={{ background: `var(--${one.slot})` }} />
                        {one.name} <b>{gb(one.size)}</b>
                    </span>
                ))}
                <span>
                    <i style={{ background: 'var(--s3)' }} />
                    Free <b>{gb(storage.free)}</b>
                </span>
            </div>
        </Section>
    );
}

function Storage({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.storage(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what its disk holds')}>
            {(storage) => <Disk storage={storage} />}
        </Exposed>
    );
}

function SignedIn({
    accounts,
    here,
}: {
    readonly accounts: readonly Account[];
    readonly here: Here;
}): ReactElement {
    return (
        <Section
            description="Each token stays in the vault; none is written to its disk."
            title="Signed in here"
        >
            {accounts.length === 0 ? (
                <div className="empty">No account is offered here.</div>
            ) : null}
            {accounts.map((one) => (
                <div className="row sign-state" key={one.id}>
                    <span className="sign-mark">
                        <Icon name="key" />
                    </span>
                    <Dot tone={one.signedIn ? 'ok' : 'warn'} />
                    <div className="tx">
                        <span className="val">{one.name}</span>
                    </div>
                    <span className="t3">{one.said}</span>
                    {one.signedIn ? null : (
                        <button
                            className="btn sm"
                            onClick={() => {
                                here.held.run({
                                    inputs: { account: one.id, on: here.spot.id },
                                    name: 'accounts.sign-in',
                                });
                            }}
                            type="button"
                        >
                            Sign in…
                        </button>
                    )}
                </div>
            ))}
        </Section>
    );
}

// invariant: a place whose setting says it signs in to nothing draws no account, and asks for none.
function Accounts({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.accounts(here.spot.id), [fleet, here.spot.id]);
    const none = /^None: (?<why>.+)$/u.exec(here.resolved?.value ?? '')?.groups?.why;
    if (none !== undefined) {
        return (
            <Section title="Signed in here">
                <div className="empty">{`No account: ${none}.`}</div>
            </Section>
        );
    }
    return (
        <>
            <Exposed follow={follow} unserved={notRead(here, 'the accounts signed in on it')}>
                {(accounts) => <SignedIn accounts={accounts} here={here} />}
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
                Vault access
            </button>
            {shown ? <Passwords here={here} /> : null}
        </div>
    );
}

// value: the glyph before a row, as the demo draws it (p-machine.js `rowIc`): 16 px, in the third text colour.
const ROW_ICON: CSSProperties = { color: 'var(--t3)', display: 'flex', flex: 'none', width: 16 };

// invariant: a secret is drawn by its name and what it is for, or its kind when no call says what it is for; nothing
// invariant: else of it is drawn, and the window holds nothing else of it.
function Readable({ secrets }: { readonly secrets: readonly Secret[] }): ReactElement {
    return (
        <Section
            description="Read from the vault when needed, never copied to its disk."
            title="What it can read"
        >
            {secrets.length === 0 ? <div className="empty">Nothing of the vault.</div> : null}
            {secrets.map((one) => (
                <div className="row" key={one.name}>
                    <span style={ROW_ICON}>
                        <Icon name="lock" />
                    </span>
                    <div className="tx">
                        <span className="val">{one.name}</span>
                    </div>
                    <span className="t3">{servedOf(one.purpose) ?? one.kind}</span>
                </div>
            ))}
        </Section>
    );
}

function Passwords({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.passwords(here.spot.id), [fleet, here.spot.id]);
    return (
        <Exposed follow={follow} unserved={notRead(here, 'what it can read from the vault')}>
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
    const figures: readonly (readonly [string, string, string])[] = [
        [
            'Uptime',
            uptime === undefined ? DASH : String(uptime),
            uptime === undefined ? '' : '% · 30 days',
        ],
        [
            'Answers in',
            answersIn === undefined ? DASH : String(answersIn),
            answersIn === undefined ? '' : 'ms',
        ],
        ['Last check', hm(serving.checked), here.resolved?.value.toLowerCase() ?? serving.health],
    ];
    return (
        <div className="wgrid">
            {figures.map(([title, figure, small], at) => (
                <section className="wg fw" key={title} style={SPANS[at]}>
                    <div className="wgh">
                        <b>{title}</b>
                    </div>
                    <div className={figure === DASH ? 'fig none' : 'fig'}>
                        {figure}
                        <small>{small}</small>
                    </div>
                </section>
            ))}
        </div>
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
                    <Unserved sentence={`${here.spot.name} is not a server.`} />
                )
            }
        </Exposed>
    );
}

function Current({ id }: { readonly id: string }): null | ReactElement {
    const { fleet } = usePage();
    const { read } = useReading(useMemo(() => fleet.usage(id, 'cpu', '1h'), [fleet, id]));
    const cpu = read.kind === 'read' && !read.kept ? servedOf(read.value) : undefined;
    const value = latest(cpu);
    if (value === undefined) {
        return null;
    }
    return (
        <span className="current-load">
            {loadState(value)} · <Reading value={Math.round(value)} />% now
        </span>
    );
}

function Activity({ here }: { readonly here: Here }): ReactElement {
    return (
        <>
            {here.extension.id === 'activity' && powerOf(here) === 'on' ? (
                <Current id={here.spot.id} />
            ) : null}
            <Usage here={here} />
        </>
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
    usage: Activity,
    virtual: Virtual,
};

export function bodyOf(id: string) {
    return Object.hasOwn(BODIES, id) ? BODIES[id] : undefined;
}
