export interface Told {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

// value: what a run that ended said, its exit -1 when a signal ended it.
export const answered = (run: Bun.SyncSubprocess<'pipe', 'pipe'>): Told => ({
    exit: run.exitCode ?? -1,
    stderr: run.stderr.toString(),
    stdout: run.stdout.toString(),
});
