import { fixed } from './digest.ts' with { type: 'macro' };

// invariant: the program carries the digest its build fixed for the guard of the system it was built for, and no
// other: the bundler takes the branch of its target alone. The child of a plan holds the guard's bytes to it before
// each step it runs as root.
export const guardDigest =
    process.platform === 'darwin'
        ? fixed('darwin-arm64', 'supervise')
        : fixed('linux-arm64', 'supervise');
