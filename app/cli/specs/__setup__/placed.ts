import { renameSync, writeFileSync } from 'node:fs';

// invariant: a file the runner hands a run is placed whole, never rewritten where it stands: it is written under a
// name of its own beside its place, then renamed onto it. The global setup of every run of the stories writes it, so a
// run beside it that opened the file before keeps the whole one it opened, never one emptied under it.
export function placed(at: string, data: string, mode = 0o644): void {
    const aside = `${at}.${process.pid}`;
    writeFileSync(aside, data, { mode });
    renameSync(aside, at);
}
