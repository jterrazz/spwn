import type { Progress } from '../../../../../kernel/call/progress.ts';

// value: what a clone copies, the subject its refusal names, and what hears its output as it runs, none for a clone
// that tells nothing.
export type Cloned = {
    readonly heard?: (said: string) => void;
    readonly source: string;
    readonly subject: string;
};

// value: the lines `tart clone` prints on its output, a pipe, as it pulls an image from a registry (LA-L0's recording
// of tart 2.42.0, `toolkit/t0/la-l0-measure.txt`, H1): the disk's compressed size once, then a whole percent alone on
// a line about once a second; a pull from a warm cache prints neither.
const disk = /^pulling disk \((?<amount>\d+(?:\.\d+)?) (?<unit>[KMGT]?B) compressed\)\.\.\.$/u;
const percent = /^(?<value>\d{1,3})%$/u;

// value: the bytes of one unit as `tart` writes a size, a thousand to the next.
const units: Readonly<Record<string, number>> = {
    B: 1,
    GB: 1e9,
    KB: 1e3,
    MB: 1e6,
    TB: 1e12,
};

// value: the size a disk line says, in bytes, none when the line says no size.
function sizeOf(line: string): number | undefined {
    const said = disk.exec(line)?.groups;
    const unit = units[said?.unit ?? ''];
    return said?.amount === undefined || unit === undefined
        ? undefined
        : Math.round(Number(said.amount) * unit);
}

// invariant: a measure is told only from a whole line `tart` printed: a whole percent from 0 to 100, of the size its
// disk line said when it said one; a line cut between two chunks is read once whole, and any other line measures
// nothing, so a pull that prints no percent tells no measure. A disk line alone says that this very run pulls.
export function pulled(progress: Progress, begun?: () => void): (said: string) => void {
    let held = '';
    let size: number | undefined;
    return (said) => {
        const lines = (held + said).split('\n');
        held = lines.pop() ?? '';
        for (const line of lines) {
            const pulling = sizeOf(line);
            if (pulling !== undefined) {
                begun?.();
            }
            size = pulling ?? size;
            const value = Number(percent.exec(line)?.groups?.value ?? Number.NaN);
            if (value <= 100) {
                progress.measure(
                    size === undefined
                        ? { kind: 'percent', value }
                        : { kind: 'percent', size, value },
                );
            }
        }
    };
}
