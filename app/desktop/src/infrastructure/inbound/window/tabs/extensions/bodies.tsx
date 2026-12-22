import { Dot, Section } from '@spwn/components/graphite';
import { useMemo, useState } from 'react';
import type { ComponentType, CSSProperties, ReactElement } from 'react';

import type { Account, Secret } from '../../../../../application/fleet/exposed.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { Icon } from '../../parts/icons.tsx';
import { Awake, Virtual } from './devices.tsx';
import { Exposed } from './exposed.tsx';
import { notRead } from './here.tsx';
import type { Here } from './here.tsx';
import { Jobs } from './jobs.tsx';
import { Network } from './network.tsx';
import { Servers } from './serving.tsx';
import { Storage } from './storage.tsx';
import { Usage } from './usage.tsx';

function SignedIn({
    accounts,
    here,
}: {
    readonly accounts: readonly Account[];
    readonly here: Here;
}): ReactElement {
    return (
        <Section title="Sign-ins">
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
                                    windowService: one.name,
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
            <Section title="Sign-ins">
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
                Vault approvals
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
        <Section title="Vault entries">
            <div className="empty">
                An approval is a record. No build of Spwn hands the value to a machine yet.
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
        <Exposed follow={follow} unserved={notRead(here, 'what you approved it for in the vault')}>
            {(secrets) => <Readable secrets={secrets} />}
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
    virtual: Virtual,
};

export function bodyOf(id: string) {
    return Object.hasOwn(BODIES, id) ? BODIES[id] : undefined;
}
