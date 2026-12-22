// invariant: what Spwn reads of a manager is asked in one language, whatever the machine speaks: dpkg translates the
// line that says a package was unpacked, and a decimal of `stat` is written with the comma of the machine.

// value: words that only read, run whole in the C locale: nothing of the person's runs under them.
export function inC(words: readonly string[]): readonly string[] {
    return ['env', 'LC_ALL=C', ...words];
}

// invariant: an install runs the package's own scripts, which keep the machine's locale but for its messages.
export function saidInC(words: readonly string[]): readonly string[] {
    return ['env', '-u', 'LC_ALL', 'LC_MESSAGES=C', ...words];
}
