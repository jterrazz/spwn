import { noGit, ownGit } from '../../../../engine/system/contract/chosen.ts';
import { badValue, unknownSetting } from '../../contract/errors.ts';

// value: a setting as an entry of the store declares it. No listed value means any value.
export type Declared = {
    readonly hidden?: boolean;
    readonly name: string;
    readonly values: readonly string[];
};

const name = /^[a-z0-9][a-z0-9-]{0,62}$/u;

export function named(raw: string): string {
    if (!name.test(raw)) {
        throw unknownSetting.of(raw);
    }
    return raw;
}

// invariant: a setting that lists its values takes no other.
export function accept(declared: Declared, value: string): void {
    if (declared.values.length > 0 && !declared.values.includes(value)) {
        throw badValue.of(`${declared.name}=${value}`);
    }
}

// invariant: a step of a setting runs in the home of the user it is for, whatever folder the machine starts a command
// in, which no step chooses (a guest of `tart exec` starts one in its user's home, the emulated guest of the proofs in
// `/`), so a path a step names from the home is the home's (plan amendment 203 (b)): the machine's own `/bin/sh`, named
// from the root (plan amendment 204), moves there, then runs the step's words in its place, handed whole as its
// arguments and never spliced into its words; a home it does not say, or cannot enter, ends it 70 before anything runs.
const home = 'h=$HOME; [ -n "$h" ] && [ -d "$h" ] && cd -- "$h" || exit 70';
const fromHome = `${home}; exec "$@"`;

// invariant: a step that runs git takes the one every script of Spwn takes (`ownGit`): on a Mac whose own is Apple's
// stand-in, Homebrew's, or none, and the step then ends in a sentence, so no window of Apple opens.
const gitFromHome = [
    home,
    ...ownGit,
    `[ -z "$stub" ] || { echo '${noGit}' >&2; exit 1; }`,
    'shift; [ -n "$git" ] || git=git; exec "$git" "$@"',
].join('\n');

// value: the exit `fromHome` ends a step with when the user's HOME is unset or names no folder it can enter.
export const homeless = 70;

// value: the words a step of a setting runs as, from the home (`fromHome`).
export function atHome(words: readonly string[]): readonly string[] {
    return ['/bin/sh', '-c', words[0] === 'git' ? gitFromHome : fromHome, 'sh', ...words];
}

// invariant: a setting with steps says each, in the order they ran; one with none says only what became of its
// value.

export function effect(did: readonly string[], otherwise: string): string {
    return did.length === 0 ? otherwise : did.join(', then ');
}
