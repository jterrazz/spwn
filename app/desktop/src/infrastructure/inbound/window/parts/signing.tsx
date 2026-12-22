import { Button } from '@spwn/components/graphite';
import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import type { SignIn } from '../../../../application/fleet/gateway.ts';
import { usePage } from '../shell/context.tsx';

// value: the accounts read again: whether they are being read, and whether the last look was refused.
export type Again = {
    readonly busy: boolean;
    readonly lost: boolean;
    readonly run: () => void;
};

// value: where a sign-in is, as far as the window can know: Terminal opening, its owner in it, or back from it.
type Phase = 'away' | 'back' | 'opening' | 'rest';

// value: why a sign-in did not open, as a sentence, and what is left to do.
const refusedAs = (why: string): string =>
    `${why.charAt(0).toUpperCase()}${why.slice(1)}${/[.!?]$/u.test(why) ? '' : '.'} Try again.`;

export const unreadOf = (name: string): string =>
    `Spwn could not read whether you are signed in to ${name}.`;

function saysOf(name: string, phase: Phase, why: string | undefined, unknown: boolean): string {
    if (phase === 'opening') {
        return 'Opening Terminal.';
    }
    if (unknown) {
        return unreadOf(name);
    }
    if (phase === 'away') {
        return 'Waiting for you to finish in Terminal.';
    }
    return phase === 'back'
        ? 'Not signed in yet. Finish in Terminal, or sign in again.'
        : (why ?? `Terminal opens with ${name}’s own sign-in. Spwn never sees your password.`);
}

type Opening = NonNullable<NonNullable<ReturnType<typeof usePage>['shell']>['signIn']>;

// invariant: Terminal opening says nothing of who signed in. The check is read again when the window is back in front.
function useSigning(again: Again, machine: string, service: string, open: Opening) {
    const { begin, shell } = usePage();
    const [phase, setPhase] = useState<Phase>('rest');
    const [why, setWhy] = useState<string>();
    const look = (): void => {
        setPhase('back');
        again.run();
    };
    const latest = useRef(look);
    useEffect(() => {
        latest.current = look;
    });
    const focused = shell?.focused;
    const opened = phase === 'away' || phase === 'back';
    useEffect(
        () =>
            opened
                ? focused?.(() => {
                      latest.current();
                  })
                : undefined,
        [focused, opened],
    );
    const press = (): void => {
        setPhase('opening');
        begin(async () => {
            const result = await open(machine, service);
            const refused = result.state === 'refused';
            setWhy(refused ? result.why : undefined);
            setPhase(refused ? 'rest' : 'away');
            if (refused) {
                again.run();
            }
        });
    };
    return { look, phase, press, why };
}

// value: an account the computer waits for, whose sign-in the app opens in Terminal.
export function Signing({
    again,
    first,
    machine,
    one,
    open,
    service,
}: {
    readonly again: Again;
    readonly first: boolean;
    readonly machine: string;
    readonly one: SignIn;
    readonly open: Opening;
    readonly service: string;
}): ReactElement {
    const { look, phase, press, why } = useSigning(again, machine, service, open);
    const { name } = one;
    const unknown = one.unknown === true || (again.lost && phase === 'back');
    const looks = unknown || phase === 'away';
    const busy = again.busy || phase === 'opening';
    const said = again.busy
        ? `Checking whether you are signed in to ${name}.`
        : saysOf(name, phase, why === undefined ? undefined : refusedAs(why), unknown);
    return (
        <>
            <div className="tx">
                <b>{name}</b>
                <span role="status">{said}</span>
            </div>
            <Button
                disabled={busy}
                press={looks ? look : press}
                weight={first && !looks ? 'primary' : 'secondary'}
            >
                {looks ? 'Check again' : `Sign in to ${name}`}
            </Button>
        </>
    );
}
