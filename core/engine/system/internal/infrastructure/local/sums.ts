import { fixed } from './digest.ts' with { type: 'macro' };

declare const SPWN_DOOR: string | undefined;
declare const SPWN_GUARD: string | undefined;

// invariant: the program carries the digest its build fixed for the door of the system it was built for, and no
// other: the define of its recipe, or the text of the macro, the bundler taking the branch of its target alone.
export function doorDigest(): string {
    if (typeof SPWN_DOOR === 'string') {
        return SPWN_DOOR;
    }
    return process.platform === 'darwin' ? fixed('darwin-arm64') : fixed('linux-arm64');
}

// invariant: the guard's digest is fixed as the door's is. The child of a plan holds the guard's bytes to it before
// each step it runs as root.
export function guardDigest(): string {
    if (typeof SPWN_GUARD === 'string') {
        return SPWN_GUARD;
    }
    return process.platform === 'darwin'
        ? fixed('darwin-arm64', 'supervise')
        : fixed('linux-arm64', 'supervise');
}
