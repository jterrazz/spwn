import { newMachine } from '@spwn/core/engine/extensiontest';
import type { System } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import { defineSystem, macos, settled } from '@spwn/test/double';

import { awake } from '../../../extension.ts';
import { watched } from './awake.ts';
import type { Watched } from './awake.ts';

// value: how a proof ends: the refusals of the emulated systems it left unread, `settled` when there are none; a
// refusal the proof expects is read so, and named whole.
export function ended(): string {
    try {
        settled();
        return 'settled';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: the moment of every ground, read from the Mac's own clock.
export const moment = new Date(macos.ground.moment ?? '');

// value: the moment that many minutes past the moment of every ground.
export function at(minutes: number): Date {
    return new Date(moment.getTime() + minutes * 60_000);
}

function said(when: Date): string {
    return when.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

// value: a Mac with a battery at that charge, drawing from it or from its adapter, its clock that many minutes past
// the moment of every ground.
export function laptop(percent: number, unplugged: boolean, later = 0): System {
    const when = said(at(later));
    const power = { battery: true, onBattery: unplugged, percent };
    const ground = { ...macos.ground, moment: when, power };
    return systemOf(defineSystem({ ...macos, ground }));
}

export function desktop(): System {
    return systemOf(macos);
}

export function on(system: System): Watched {
    return watched(newMachine('mac', awake()).on(system));
}
