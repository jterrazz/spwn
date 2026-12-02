import { soundButton } from './button.ts';
import type { Button } from './button.ts';
import { soundAside } from './cells.ts';
import type { Cell } from './cells.ts';
import { firstOf, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';

// value: what a setting is changed with: a choice among a few, each option a button and the one picked marked; or a
// switch, on or off, with the button a press on it makes.
export type Control = Choice | Switch;

// value: one option of a choice: the button a press on it makes, whose label it is read by, and whether it is the
// one picked.
export type Choosing = { readonly action: Button | null; readonly picked: boolean };

export type Choice = { readonly kind: 'choice'; readonly options: readonly Choosing[] };

export type Switch = {
    readonly kind: 'switch';
    readonly on: boolean;
    readonly press: Button | null;
};

// value: one setting of a form: its label, what it does in a sentence, and what it is changed with.
export type Setting = {
    readonly control: Control | null;
    readonly detail: string;
    readonly label: string;
};

export type Form = {
    readonly aside?: Cell | undefined;
    readonly kind: 'form';
    readonly rows: readonly Setting[];
    readonly title: string;
};

export function choosing(given: Init<Choosing> = {}): Choosing {
    return wired({ action: null, picked: false, ...given });
}

export function choice(given: Init<Choice> = {}): Choice {
    return wired({ kind: 'choice', options: [], ...given });
}

export function switcher(given: Init<Switch> = {}): Switch {
    return wired({ kind: 'switch', on: false, press: null, ...given });
}

export function setting(given: Init<Setting> = {}): Setting {
    return wired({ control: null, detail: '', label: '', ...given });
}

export function form(given: Init<Form> = {}): Form {
    return wired({ kind: 'form', rows: [], title: '', ...given });
}

function soundOption(label: string, option: Choosing): string {
    return option.action === null
        ? `an option of ${quoted(label)} makes no press`
        : soundButton(option.action);
}

function soundChoice(label: string, held: Choice): string {
    const said = firstOf(held.options.map((option) => soundOption(label, option)));
    const picked = held.options.filter((option) => option.picked).length;
    if (said !== '') {
        return said;
    }
    return held.options.length < 2 || picked !== 1
        ? `the choice of ${quoted(label)} has fewer than two options, or not exactly one picked`
        : '';
}

function soundSwitch(label: string, held: Switch): string {
    return held.press === null
        ? `the switch of ${quoted(label)} makes no press`
        : soundButton(held.press);
}

// invariant: a setting says its label and is changed with something: a choice of two options or more, exactly one of
// them picked and each a sound button, or a switch whose press is a sound button.
function soundSetting(held: Setting): string {
    if (held.label === '') {
        return 'a setting has no label';
    }
    if (held.control === null) {
        return `the setting ${quoted(held.label)} is changed with nothing`;
    }
    return held.control.kind === 'choice'
        ? soundChoice(held.label, held.control)
        : soundSwitch(held.label, held.control);
}

export function soundForm(held: Form): string {
    if (held.title === '') {
        return 'a form has no title';
    }
    const said = firstOf(held.rows.map((row) => soundSetting(row)));
    return said === '' ? soundAside(held.aside) : said;
}
