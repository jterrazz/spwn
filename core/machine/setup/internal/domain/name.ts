const word = /^[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;

// invariant: a name of a Mac is lowercase letters, digits and dashes, a letter first and no dash last, at most 63
// of them: a word every device, every shell and every address takes as it is.

export function sound(name: string): boolean {
    return word.test(name);
}
