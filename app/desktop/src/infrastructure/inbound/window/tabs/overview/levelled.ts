import type { Tone } from '@spwn/components/graphite';

import type { Resolved } from '../../../../../application/fleet/levels.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { capital, idOf } from '../../pages/machine/machine.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import type { Around, Body } from './body.ts';

export function roomOf(around: Around): Body {
    const { device } = around.seat;
    const [total, kept] = [servedOf(device.memory), servedOf(device.kept)];
    const free = freeMemory(device, around.operations);
    const answers = device.reach === 'ok';
    const segments = (servedOf(device.machines) ?? []).flatMap((machine) => {
        const size = servedOf(machine.memory);
        const holds =
            machine.power === 'running' ||
            around.operations.some((one) => one.target === machine.id && one.ended === undefined);
        return holds && size !== undefined && total !== undefined
            ? [
                  {
                      colour: servedOf(machine.colour) ?? '--rest',
                      name: machine.id,
                      size,
                      width: (size / total) * 100,
                  },
              ]
            : [];
    });
    if (total === undefined) {
        return { kind: 'figure' };
    }
    const given = segments.reduce((sum, one) => sum + one.size, 0);
    return {
        figure: String(answers && free !== undefined ? free : given),
        ...(kept === undefined ? {} : { kept: { size: kept, width: (kept / total) * 100 } }),
        kind: 'room',
        segments,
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
