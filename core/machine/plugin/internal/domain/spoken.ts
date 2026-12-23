import { env } from './pathed.ts';

// invariant: what Spwn reads of a manager is asked in one language, whatever the machine speaks: dpkg translates the
// line that says a package was unpacked, and a decimal of `stat` is written with the comma of the machine.

// value: words that only read, run whole in the C locale: nothing of the person's runs under them.
export function inC(words: readonly string[]): readonly string[] {
    return [env, 'LC_ALL=C', ...words];
}

// invariant: gettext reads LANGUAGE first, so the scripts of a package keep the machine's locale, LC_ALL included.
export function saidInC(words: readonly string[]): readonly string[] {
    return [env, 'LANGUAGE=C', ...words];
}
