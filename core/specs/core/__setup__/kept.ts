import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineExtension, keepRunning } from '../../../extension/extension.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { debian } from './library.ts';
import { fleet } from './machines.ts';
import type { Fleet } from './machines.ts';
import { devAndLab } from './steps.ts';
import { listed } from './tart.ts';

const minute = 60_000;

// value: an extension that keeps a machine running, off until it is turned on, as servers is.
export const keeper = defineExtension({
    grants: [keepRunning],
    name: 'keeper',
    opt: true,
    space: 'machine',
    summary: 'Keep a machine running.',
});

// value: what a Mac of 64 GB says of its power, on its battery below 100.
export const mac = (percent: number): ((line: string) => string | undefined) => {
    const source = percent === 100 ? 'AC Power' : 'Battery Power';
    return (line) =>
        ({
            '/usr/bin/pmset -g batt': `Now drawing from '${source}'\n -InternalBattery-0 (id=1)\t${String(percent)}%; discharging; present: true\n`,
            '/usr/sbin/sysctl -n hw.memsize': '68719476736\n',
        })[line];
};

// value: the configuration of a Linux guest of 4 GB, where the engine reads its size.
const sized = '{"os":"linux","cpuCount":4,"memorySize":4294967296}';

// value: the size of each guest written where the engine reads it.
export function sizedAll(on: Fleet, guests: readonly { readonly name: string }[]): void {
    for (const { name } of guests) {
        const folder = join(on.home, leaf, 'vms/vms', name);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'config.json'), sized, { mode: 0o600 });
    }
}

type Adds = Pick<
    NonNullable<Parameters<typeof fleet>[1]>,
    'besides' | 'extensions' | 'guests' | 'world'
>;

type Kept = { readonly on: Fleet; readonly tick: (minutes?: number) => Promise<void> };

// value: `dev` running and `lab` stopped on a Mac of 64 GB, with what a proof adds, and a tick of the engine's beats on a
// clock moved by hand.
export async function kept(percent = 100, more: Adds = {}): Promise<Kept> {
    let at = Date.parse('2026-12-22T12:00:00Z');
    const on = await fleet(devAndLab, {
        extensions: [keeper],
        ...more,
        guests: {
            ...debian([]),
            ...more.guests,
            says: mac(percent),
        },
        world: { ...more.world, clock: { now: () => new Date(at) } },
    });
    sizedAll(on, devAndLab);
    return {
        on,
        tick: async (minutes = 1) => {
            at += minutes * minute;
            const context = withMaintenance(background(), () => () => undefined);
            await on.core.beats.tick(context, at, () => undefined);
        },
    };
}

// value: a guest that stops with nobody asking Spwn.
export function crashed(on: Fleet, name: string): void {
    on.double.run({ argv: ['tart', 'stop', '--timeout', '0', name] });
}

// value: the machines the hypervisor itself says run.
export const running = (on: Fleet): readonly string[] =>
    devAndLab.map((one) => one.name).filter((name) => listed(on.double, name) === true);
