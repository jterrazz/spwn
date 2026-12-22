import type { Tone } from '@spwn/components/graphite';
import type { ComponentProps } from 'react';

import type { Read } from '../../../../application/fleet/read.ts';
import type { Absent } from '../../../../application/fleet/rules.ts';
import type { Pose } from '../parts/ghost.tsx';
import type { IconName } from '../parts/icons.tsx';
import type { OperationLine } from '../parts/operation.tsx';

export type Spawning = Omit<ComponentProps<typeof OperationLine>, 'size'>;

export type TreeMachine = {
    readonly icon: IconName;
    readonly id: string;
    readonly name: string;
    // value: set in the moments after a spawn completed on the machine: its dot ripples once.
    readonly spawned?: true;
    readonly spawning?: Spawning;
    readonly tone: Tone;
    readonly word: string;
};

export type TreeDevice = {
    readonly id: string;
    readonly local: boolean;
    readonly machines: readonly TreeMachine[];
    readonly name: string;
    // value: 'unmeasured' when the engine serves no reach for the device: drawn by locality, never as away.
    readonly reach: 'away' | 'ok' | 'unmeasured';
};

export type Running = { readonly label: string; readonly target: string };

export type ShellView = {
    // value: the name of each computer still being made, by the id its page already has.
    readonly creating?: Readonly<Record<string, string>>;
    // value: the devices kept while their list is read again or keeps failing, or a list never read that failed.
    readonly refreshing?: Read<unknown>;
    readonly devices: readonly TreeDevice[];
    // value: `absent` is the line of an engine nobody answers, which the sidebar says in its sentence under the ghost.
    readonly engine: { readonly absent?: Absent; readonly pose: Pose; readonly said: string };
    readonly readingExtensions?: true;
    readonly extensions: Readonly<Record<string, string>>;
    readonly machinefiles: Readonly<Record<string, string>>;
    // value: the needs of now counted, or null while the needs are not read: unmeasured, drawn as a dash.
    readonly now: null | number;
    readonly running: readonly Running[];
};

export function plural(n: number, word: string): string {
    return `${n} ${n === 1 ? word : `${word}s`}`;
}

export function engineName(view: ShellView): string {
    return view.now === null || view.now === 0
        ? view.engine.said
        : `${view.engine.said} · ${plural(view.now, 'need')} you`;
}

export function deviceOf(view: ShellView, id: string): TreeDevice | undefined {
    return view.devices.find(
        (device) => device.id === id || device.machines.some((each) => each.id === id),
    );
}
