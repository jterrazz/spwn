import type { Tone } from '@spwn/components/graphite';

import type { Resolved } from '../../../../../application/fleet/levels.ts';
import { capital, idOf } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import type { Around, Body } from './body.ts';

const ORIGIN: Readonly<Record<Resolved['from'], (seat: Seat) => string>> = {
    all: () => 'From All machines',
    device: (seat) => `From ${seat.device.name}`,
    here: () => 'Changed here',
};

// invariant: a setting says what was asked for, never that an account is signed in or a device is awake now.
export function accountsOf(around: Around, resolved: Resolved): Body {
    const signedOut = around.needs.some(
        (one) =>
            one.machine === idOf(around.seat) &&
            one.resolution.kind === 'act' &&
            one.resolution.call.name === 'accounts.sign-in',
    );
    const tone: Tone = signedOut && around.seat.device.reach === 'ok' ? 'warn' : 'off';
    return { kind: 'said', line: ORIGIN[resolved.from](around.seat), text: resolved.value, tone };
}

const UNTIL = /^(?<until>Until [^,]+), (?<then>.+)$/u;

export function awakeOf(around: Around, resolved: Resolved): Body {
    const answers = around.seat.device.reach === 'ok';
    const until = UNTIL.exec(resolved.value);
    if (answers && until?.groups?.until !== undefined && until.groups.then !== undefined) {
        return {
            act: {
                call: {
                    inputs: { bare: 'yes', for: idOf(around.seat), name: 'awake', value: 'off' },
                    name: 'settings.set',
                },
                label: 'Stop keeping awake…',
            },
            figure: until.groups.until,
            kind: 'figure',
            line: capital(until.groups.then),
            verdict: true,
        };
    }
    return { figure: resolved.value, kind: 'figure', verdict: true };
}
