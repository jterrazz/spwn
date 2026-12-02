import { unproven } from './refusal.ts';

// value: the most bytes a name holds on both systems, and the most a path or a link's text holds on Darwin, the
// smaller of the two systems' limits.
const longestName = 255;
const longestPath = 1023;

function bytesOf(text: string): number {
    return new TextEncoder().encode(text).length;
}

function wellFormed(text: string, what: string): void {
    if (!text.isWellFormed()) {
        unproven(`${what} holding a lone surrogate`);
    }
}

// invariant: a name is looked up or made only when a kernel case could show what it answers: whole characters, at most
// 255 bytes, and on Darwin printable ASCII alone, since no case shows its foldings (é in its two forms, ß, the sigmas).
export function nameKnown(name: string, caseless: boolean): void {
    wellFormed(name, 'a name');
    if (bytesOf(name) > longestName) {
        unproven(
            `a name of ${String(bytesOf(name))} bytes, past the ${String(longestName)} a name holds`,
        );
    }
    if (caseless && !/^[ -~]*$/u.test(name)) {
        unproven(`the name ${JSON.stringify(name)} on Darwin, outside ASCII`);
    }
}

// invariant: a path or a link's text is walked only when whole characters, at most 1023 bytes, and with no slash at its
// end, none of which a kernel case shows.
export function pathKnown(path: string, what = 'a path'): void {
    wellFormed(path, what);
    if (bytesOf(path) > longestPath) {
        unproven(
            `${what} of ${String(bytesOf(path))} bytes, past the ${String(longestPath)} it holds`,
        );
    }
    if (path.length > 1 && path.endsWith('/')) {
        unproven(`${what} ending in a slash, ${JSON.stringify(path)}`);
    }
}
