import { Button, Dot, Section } from '@spwn/components/graphite';
import { useEffect, useRef } from 'react';
import type { ReactElement } from 'react';

import type { Account } from '../../../../../application/fleet/exposed.ts';
import { Icon } from '../../parts/icons.tsx';
import { Signing, unreadOf } from '../../parts/signing.tsx';
import type { Again } from '../../parts/signing.tsx';
import { Worded } from '../../parts/worded.tsx';
import { usePage } from '../../shell/context.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';

// invariant: an account nobody could read is offered a check, never a sign-in.
function Offered({
    again,
    here,
    one,
}: {
    readonly again: Again;
    readonly here: Here;
    readonly one: Account;
}): ReactElement {
    if (one.signedIn) {
        return (
            <>
                <div className="tx">
                    <b>{one.name}</b>
                    <span>
                        <Worded said={one.said} />
                    </span>
                </div>
                <Offer
                    call={{
                        inputs: { account: one.id, on: here.spot.id },
                        name: 'accounts.sign-out',
                        windowService: one.name,
                    }}
                    here={here}
                    row
                >
                    Sign out…
                </Offer>
            </>
        );
    }
    const unknown = one.unknown === true;
    const ask = (): void => {
        here.held.run({
            inputs: { account: one.id, on: here.spot.id },
            name: 'accounts.sign-in',
            windowService: one.name,
        });
    };
    return (
        <>
            <div className="tx">
                <b>{one.name}</b>
                <span>{unknown && one.absent !== true ? unreadOf(one.name) : one.said}</span>
            </div>
            <Button disabled={unknown && again.busy} press={unknown ? again.run : ask}>
                {unknown ? 'Check again' : 'Sign in…'}
            </Button>
        </>
    );
}

// invariant: one read at a time. A read asked for meanwhile is taken once, after the one that runs.
function useTurns({ busy, lost, run }: Again): Again {
    const more = useRef(false);
    useEffect(() => {
        if (!busy && more.current) {
            more.current = false;
            run();
        }
    });
    return {
        busy,
        lost,
        run: () => {
            if (busy) {
                more.current = true;
            } else {
                run();
            }
        },
    };
}

// invariant: a sign-in that asks its questions in Terminal is opened there by the same button as on the page of a new
// invariant: computer. Every other one runs through Ask.
export function SignedIn({
    accounts,
    again: read,
    here,
}: {
    readonly accounts: readonly Account[];
    readonly again: Again;
    readonly here: Here;
}): ReactElement {
    const open = usePage().shell?.signIn;
    const again = useTurns(read);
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
                        <Offered again={again} here={here} one={one} />
                    )}
                </div>
            ))}
        </Section>
    );
}
