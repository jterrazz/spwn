import type { Tone } from '@spwn/components/graphite';
import type { ComponentProps } from 'react';

import type { Maker } from '../../../../application/fleet/family.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import type { Absent } from '../../../../application/fleet/rules.ts';
import type { Pose } from '../parts/ghost.tsx';
import type { IconName } from '../parts/icons.tsx';
import type { OperationLine } from '../parts/operation.tsx';

export type Spawning = Omit<ComponentProps<typeof OperationLine>, 'size'>;

export type TreeMachine = {
    readonly mac?: boolean;
    readonly icon: IconName;
    readonly id: string;
    readonly maker?: Maker;
    readonly name: string;
    // value: set in the moments after a spawn completed on the machine: its dot ripples once.
    readonly spawned?: true;
    readonly spawning?: Spawning;
    readonly tone: Tone;
    // value: its setup stopped until its owner looks at it.
    readonly waits?: true;
    readonly word: string;
};

export type TreeDevice = {
    readonly id: string;
    readonly local: boolean;
    readonly machines: readonly TreeMachine[];
    readonly name: string;
    // value: 'unmeasured' when the engine serves no reach for the device: drawn by locality, never as away.
    readonly reach: 'away' | 'ok' | 'unmeasured';
    // value: nobody serves its machines, so nothing is said of how many it has.
    readonly unlisted?: true;
    readonly word?: string;
};

// value: `image` is an act on an image, or on all of them, whose name is no machine's.
export type Running = {
    readonly image?: true;
    readonly label: string;
    readonly target: string;
};

// value: the computers this window makes: the name of each by the id its page already has, and those that wait.
export type Making = {
    readonly creating: Readonly<Record<string, string>>;
    readonly waiting: readonly string[];
};

export type ShellView = {
    readonly creating?: Making['creating'];
    // value: the devices kept while their list is read again or keeps failing, or a list never read that failed.
    readonly refreshing?: Read<unknown>;
    // value: the machines are not read yet, or are the last known ones while they are read again.
    readonly reading?: true;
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

// invariant: a computer that runs and waits for its owner is never drawn as one where all is well.
export function madeIn(view: ShellView, making: Making | undefined): ShellView {
    if (making === undefined) {
        return view;
    }
    const devices = view.devices.map((device) => ({
        ...device,
        machines: device.machines.map((one) =>
            device.local && making.waiting.includes(one.id)
                ? { ...one, tone: 'warn' as const, waits: true as const }
                : one,
        ),
    }));
    return { ...view, creating: making.creating, devices };
}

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
