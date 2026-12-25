import { rmSync, statSync, writeFileSync } from 'node:fs';

const most = 1_000_000;

// value: once the clock of the disk that holds a file has moved past the instant that file was made: a disk may give one
// instant to all it makes between two ticks. It writes files of its own beside it until one has another instant.
export function ticked(path: string): void {
    const { birthtimeNs } = statSync(path, { bigint: true });
    for (let made = 0; made < most; made += 1) {
        const beside = `${path}.tick`;
        rmSync(beside, { force: true });
        writeFileSync(beside, '');
        if (statSync(beside, { bigint: true }).birthtimeNs !== birthtimeNs) {
            rmSync(beside);
            return;
        }
    }
    throw new Error(`the clock of the disk that holds ${path} never moved`);
}
