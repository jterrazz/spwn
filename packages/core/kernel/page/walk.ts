import { soundButton } from './button.ts';
import type { Button } from './button.ts';
import { soundStamp } from './cards.ts';
import type { Stamp } from './cards.ts';
import { bracketed, firstOf, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { tones } from './words.ts';
import type { Tone } from './words.ts';

// value: one stage of a walk through a few things in order, a step: its label, the page it opens, whether it is the
// current one, and the tone it was left in once it is behind, none while it is ahead.
export type Stage = {
    readonly current: boolean;
    readonly label: string;
    readonly opens: string;
    readonly tone?: Tone | undefined;
};

// value: what a step has typed: the argument a call of the step carries its text as, its label, and its text.
export type Field = { readonly argument: string; readonly label: string; readonly text: string };

// value: the step a walk is on: its label, what is needed of it in a few words, what it says then the detail of it,
// the state it is in or the field it has typed, and its buttons, the first the one that leads.
export type Stepped = {
    readonly actions: readonly Button[];
    readonly badge?: Stamp | undefined;
    readonly detail: string;
    readonly field?: Field | undefined;
    readonly label: string;
    readonly needed: string;
    readonly says: string;
};

export type Steps = {
    readonly foot: string;
    readonly kind: 'steps';
    readonly on: Stepped;
    readonly steps: readonly Stage[];
    readonly title: string;
};

export function stage(given: Init<Stage> = {}): Stage {
    return wired({ current: false, label: '', opens: '', ...given });
}

export function field(given: Init<Field> = {}): Field {
    return wired({ argument: '', label: '', text: '', ...given });
}

export function stepped(given: Init<Stepped> = {}): Stepped {
    return wired({ actions: [], detail: '', label: '', needed: '', says: '', ...given });
}

export function steps(given: Init<Steps> = {}): Steps {
    return wired({ foot: '', kind: 'steps', on: stepped(), steps: [], title: '', ...given });
}

function soundStage(held: Stage): string {
    if (held.label === '' || held.opens === '') {
        return 'a step has no label or opens no page';
    }
    return held.tone !== undefined && !tones.includes(held.tone)
        ? `a step was left in the tone ${quoted(held.tone)}, which is none of ${bracketed(tones)}`
        : '';
}

function soundStepped(held: Stepped): string {
    if (held.label === '') {
        return 'the step a walk is on has no label';
    }
    return firstOf([firstOf(held.actions.map((one) => soundButton(one))), soundStamp(held.badge)]);
}

// invariant: a walk says its title and has exactly one current step; each step says its label and the page it opens,
// a step behind is left in one of the tones, and the step it is on says its label and holds sound buttons.
export function soundSteps(held: Steps): string {
    if (held.title === '' || held.steps.filter((one) => one.current).length !== 1) {
        return 'a walk has no title, no step, or not exactly one current step';
    }
    const said = firstOf(held.steps.map((one) => soundStage(one)));
    return said === '' ? soundStepped(held.on) : said;
}
