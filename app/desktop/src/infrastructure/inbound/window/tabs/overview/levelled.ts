import type { Tone } from '@spwn/components/graphite';

import type { Resolved } from '../../../../../application/fleet/levels.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { capital, idOf } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import { givenOf } from '../../parts/given.ts';
import type { Around, Body } from './body.ts';

export function roomOf(around: Around): Body {
    const { device } = around.seat;
    const total = servedOf(device.memory);
    const given = givenOf(device, around.operations);
    const free = freeMemory(device, around.operations);
    const answers = device.reach === 'ok';
    if (total === undefined || given === undefined) {
        return { kind: 'figure' };
    }
    const { kept } = given;
    return {
        figure: String(answers && free !== undefined ? free : given.total),
        ...(kept === undefined ? {} : { kept: { size: kept.size, width: kept.share * 100 } }),
        kind: 'room',
        segments: given.parts.map(({ share, ...one }) => ({ ...one, width: share * 100 })),
        unit: `GB ${answers && free !== undefined ? 'free' : 'given'} of ${gb(total)}`,
    };
}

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
