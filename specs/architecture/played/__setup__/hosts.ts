import type { Job } from './workflows.ts';

// value: a host some suites of a file run on alone, by the form each is chosen by, and what a job that is not one
// does of them: a marked guest of either system, of a Mac or of Linux, and a Mac, for a suite or a test of Rust.
type Host = {
    readonly form: RegExp;
    readonly lacks: string;
    readonly on: (job: Job, ignored: boolean) => boolean;
};

const guests = 'its suites of a marked guest';
const hosts: readonly Host[] = [
    {
        form: /^onGuest\(|^ *[a-z.]+\(realKernels\(\)\)/mu,
        lacks: guests,
        on: (job) => job.marked,
    },
    {
        form: /^const \w+ = .*(?:'darwin'|\bmac) \? onGuest :/mu,
        lacks: `${guests} of macOS`,
        on: (job) => job.marked && job.mac,
    },
    {
        form: /^const \w+ = .*(?:'linux' \? onGuest :|(?:'darwin'|\bmac) \? describe\.skip : onGuest)/mu,
        lacks: `${guests} of Linux`,
        on: (job) => job.marked && !job.mac,
    },
    {
        form: /^const \w+ = .*=== 'darwin' \? describe : describe\.skip/mu,
        lacks: 'its tests of a Mac',
        on: (job) => job.mac,
    },
];
const rustHosts: readonly Host[] = [
    {
        form: /^#\[cfg_attr\(not\(target_os = "macos"\), ignore|^#\[cfg\(target_os = "macos"\)\]\nmod /mu,
        lacks: 'its tests of a Mac',
        on: (job) => job.mac,
    },
    {
        form: /^ *#\[ignore = "[^"]*\bmarked guest\b/mu,
        lacks: guests,
        on: (job, ignored) => job.marked && ignored,
    },
];

// value: what a test does when it leaves by itself where no marker is: it passes there, and nothing says it never ran.
const leaving =
    /^[ \t]*(?:\} else )?if\b[^{;]*(?:guestMarker|spwn-proof-guest|\bguest\(|!\s*(?:\w+\.)*marked\b)[^{;]*(?:\{\s*(?:\/\/[^\n]*\n\s*)*)?return;/mu;

export function leaves(text: string): boolean {
    return leaving.test(text);
}

// value: what the jobs that run a file skip of it, none when each of its suites meets its host.
export function lackingIn(
    file: string,
    text: string,
    by: readonly { readonly ignored: boolean; readonly job: Job }[],
): string | undefined {
    const known = file.endsWith('.rs') ? rustHosts : hosts;
    return known.find(
        (host) => host.form.test(text) && !by.some((one) => host.on(one.job, one.ignored)),
    )?.lacks;
}
