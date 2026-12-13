import type { Tone } from '@spwn/components/graphite';

import type { IconName } from './icons.tsx';

export type Pose = 'breath' | 'fill' | 'look' | 'sleep';

export type TreeMachine = {
    readonly icon: IconName;
    readonly id: string;
    readonly name: string;
    readonly tone: Tone;
    readonly word: string;
};

export type TreeDevice = {
    readonly id: string;
    readonly local: boolean;
    readonly machines: readonly TreeMachine[];
    readonly name: string;
    readonly reach: 'away' | 'ok';
};

export type Running = { readonly label: string; readonly target: string };

export type ShellView = {
    readonly devices: readonly TreeDevice[];
    readonly engine: { readonly pose: Pose; readonly said: string };
    readonly extensions: Readonly<Record<string, string>>;
    readonly machinefiles: Readonly<Record<string, string>>;
    readonly now: number;
    readonly running: readonly Running[];
};

export function plural(n: number, word: string): string {
    return `${n} ${n === 1 ? word : `${word}s`}`;
}

export function engineName(view: ShellView): string {
    return view.now === 0 ? view.engine.said : `${view.engine.said} · ${plural(view.now, 'need')} you`;
}

export function deviceOf(view: ShellView, id: string): TreeDevice | undefined {
    return view.devices.find((device) => device.id === id || device.machines.some((each) => each.id === id));
}
