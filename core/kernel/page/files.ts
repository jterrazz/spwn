import { soundAside } from './cells.ts';
import type { Cell } from './cells.ts';
import { bracketed, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { changes } from './words.ts';

// value: one line of a file as it is written, and whether it is added to it, changed in it, or plain.
export type Written = { readonly change: string; readonly text: string };

// value: one part of a line of what a thing holds: another thing by its name, or a word between two.
export type Part = Chip | Word;

export type Chip = {
    readonly kind: 'chip';
    readonly label: string;
    readonly mark: string;
    readonly opens?: string | undefined;
    readonly quiet: boolean;
};
export type Word = { readonly kind: 'word'; readonly text: string };

export type Held = { readonly label: string; readonly parts: readonly Part[] };

export type Code = {
    readonly aside?: Cell | undefined;
    readonly kind: 'code';
    readonly lines: readonly Written[];
    readonly title: string;
};

export type Holds = {
    readonly aside?: Cell | undefined;
    readonly kind: 'holds';
    readonly rows: readonly Held[];
    readonly title: string;
};

export type Words = {
    readonly aside?: Cell | undefined;
    readonly kind: 'words';
    readonly text: string;
    readonly title: string;
};

export function written(given: Init<Written> = {}): Written {
    return wired({ change: '', text: '', ...given });
}

export function chip(given: Init<Chip> = {}): Chip {
    return wired({ kind: 'chip', label: '', mark: '', quiet: false, ...given }, ['opens']);
}

export function word(given: Init<Word> = {}): Word {
    return wired({ kind: 'word', text: '', ...given });
}

export function held(given: Init<Held> = {}): Held {
    return wired({ label: '', parts: [], ...given });
}

export function code(given: Init<Code> = {}): Code {
    return wired({ kind: 'code', lines: [], title: '', ...given });
}

export function whatHolds(given: Init<Holds> = {}): Holds {
    return wired({ kind: 'holds', rows: [], title: '', ...given });
}

export function words(given: Init<Words> = {}): Words {
    return wired({ kind: 'words', text: '', title: '', ...given });
}

export function soundCode(one: Code): string {
    if (one.title === '') {
        return 'the lines of a file have no title';
    }
    const line = one.lines.find((each) => !changes.includes(each.change));
    if (line !== undefined) {
        return `a line of ${quoted(one.title)} is ${quoted(line.change)}, which is none of ${bracketed(changes)}`;
    }
    return soundAside(one.aside);
}

export function soundHolds(one: Holds): string {
    if (one.title === '') {
        return 'what a thing holds has no title';
    }
    return one.rows.some((row) => row.label === '')
        ? `a line of ${quoted(one.title)} has no label, or a part of no kind`
        : soundAside(one.aside);
}

export function soundWords(one: Words): string {
    return one.title === '' || one.text === ''
        ? 'a paragraph has no title or no words'
        : soundAside(one.aside);
}
