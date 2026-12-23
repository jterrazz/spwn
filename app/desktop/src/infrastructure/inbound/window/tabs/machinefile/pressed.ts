import type { Call } from '../../../../../application/fleet/model.ts';
import type { Refused } from '../../parts/refused.tsx';
import type { Repair, Setting, Verb } from './seen.ts';

// value: what the body does when the owner presses something: ask an act, choose Apply or Keep for a program, repair one app, open
// value: an overlay it does not own, or another page.
export type Pressed = {
    readonly act: (call: Call) => void;
    readonly built: (call: Call) => boolean;
    readonly change: (opener: HTMLElement) => void;
    readonly edit: (verb: Extract<Verb, { kind: 'edit' }>, opener: HTMLElement) => void;
    readonly go: (route: string) => void;
    readonly pick: (name: string, apply: boolean) => void;
    readonly picked: (name: string) => boolean;
    // value: why the last update of an app did not go, said beside the apps.
    readonly refused: Refused | undefined;
    readonly repair: (repair: Repair) => void;
    readonly why: (setting: Setting, opener: HTMLElement) => void;
};

// value: what the owner unfolded: settings by key, areas by title, and the technical detail.
export type Unfolded = {
    readonly areas: ReadonlySet<string>;
    readonly detail: boolean;
    readonly settings: ReadonlySet<string>;
    readonly toggle: (what: string) => void;
};
