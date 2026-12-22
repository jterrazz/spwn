import { Dot, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Account } from '../../../../../application/fleet/exposed.ts';
import { Icon } from '../../parts/icons.tsx';
import { Signing } from '../../parts/signing.tsx';
import type { Again } from '../../parts/signing.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Here } from './here.tsx';

function Offered({ here, one }: { readonly here: Here; readonly one: Account }): ReactElement {
    return (
        <>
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
        </>
    );
}

// invariant: a sign-in that asks its questions in Terminal is opened there by the same button as on the page of a new
// invariant: computer. Every other one runs through Ask.
export function SignedIn({
    accounts,
    again,
    here,
}: {
    readonly accounts: readonly Account[];
    readonly again: Again;
    readonly here: Here;
}): ReactElement {
    const open = usePage().shell?.signIn;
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
                    {open !== undefined && one.terminal === true && !one.signedIn ? (
                        <Signing
                            again={again}
                            first={false}
                            machine={here.spot.id}
                            one={one}
                            open={open}
                            service={one.id}
                        />
                    ) : (
                        <Offered here={here} one={one} />
                    )}
                </div>
            ))}
        </Section>
    );
}
