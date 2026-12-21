import { explained } from '@spwn/core/kernel/failure/mode';

import { badName, invalid, reserved } from '../../contract/modes.ts';
import { clean } from './filesystem.ts';

// value: the source that ships with the program, and the word the owner's own files are listed under.
export const shipped = 'spwn';
export const yours = 'yours';

const baseWord = /^[a-z0-9][a-z0-9.-]{0,62}$/u;
const sourceWord = /^[a-z][a-z0-9-]{0,62}$/u;
const climbing = '..';

// value: a name of the Library as it is written: a bare name is a file of the owner, `@spwn/<name>` one that ships
// with the program, `@<source>/<name>` one of a shared source he follows. Source is empty for a file of his.
export class Name {
    readonly base: string;
    readonly source: string;

    constructor(source: string, base: string) {
        this.base = base;
        this.source = source;
    }

    isYours(): boolean {
        return this.source === '';
    }

    toString(): string {
        return this.isYours() ? this.base : `@${this.source}/${this.base}`;
    }

    // value: the source a name is listed under: `yours`, `spwn`, or the shared source's name.
    listed(): string {
        return this.isYours() ? yours : this.source;
    }

    equals(other: Name): boolean {
        return this.source === other.source && this.base === other.base;
    }
}

// invariant: a name says its source, and nothing else picks one: there is no order between the sources, so a bare
// name is never read as a shipped file, and `@yours/x` is no name.
export function named(written: string): Name {
    if (written.startsWith('@')) {
        const after = written.slice(1);
        const cut = after.indexOf('/');
        const from = cut === -1 ? after : after.slice(0, cut);
        const name = cut === -1 ? '' : after.slice(cut + 1);
        if (
            cut === -1 ||
            !sourceWord.test(from) ||
            from === yours ||
            !baseWord.test(name) ||
            name.includes(climbing)
        ) {
            throw badName.of(written);
        }
        return new Name(from, name);
    }
    if (!isBase(written)) {
        throw badName.of(written);
    }
    return new Name('', written);
}

// invariant: a bare name a file gives names a file of that file's own source, never one that ships.
export function resolved(name: Name, from: string): Name {
    return name.isYours() ? new Name(from, name.base) : name;
}

// invariant: a shared source is named like a file's base, and never with the word of a source the program already
// has.
export function sourceNamed(written: string): string {
    if (!sourceWord.test(written)) {
        throw badName.of(written);
    }
    if (written === shipped || written === yours) {
        throw reserved.of(written);
    }
    return written;
}

// invariant: the folder of a shared source is a path inside its repository, written as such: never absolute, never
// climbing, its root when empty.
export function inside(written: string): string {
    if (written.startsWith('/') || written.includes(climbing)) {
        throw explained(invalid, written, {
            repair: 'give a path like `--folder team/library` without .., or omit --folder for the repository root',
            when: '--folder must name a relative subdirectory inside the repository',
        });
    }
    return clean(`/${written.trim()}`).slice(1);
}

// value: whether a name, without its source, is lowercase letters, digits, dots and dashes, and climbs no folder.
export function isBase(written: string): boolean {
    return baseWord.test(written) && !written.includes(climbing);
}
