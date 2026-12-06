import type { Measure, Progress } from '../../../../../kernel/call/progress.ts';

// value: what the real `tart clone` 2.42.0 printed on its output, a pipe and no terminal, as it pulled the ubuntu image
// pinned by its digest into an empty TART_HOME, each chunk as it arrived (LA-L0, `toolkit/t0/la-l0-measure.txt`, H1,
// 2026-12-05): its two steps, then a whole percent alone on a line about once a second, then its last step. Its errors
// said nothing; it exited 0 after 21.45 s.
export const recorded: readonly string[] = [
    'pulling manifest...\n',
    'pulling disk (3.1 GB compressed)...\n',
    ...[0, 4, 11, 17, 22, 27, 33, 40, 46, 52, 56, 63, 67, 74, 80, 86, 93, 98, 100].map(
        (percent) => `${String(percent)}%\n`,
    ),
    'pulling NVRAM...\n',
];

// value: the size the recorded pull said of its disk, in bytes, as the program writes it: 3.1 GB.
export const recordedSize = 3_100_000_000;

// value: the progress of an operation as a proof holds it: each step begun and each measure told, in order.
export function heldProgress(): Progress & {
    readonly measures: Measure[];
    readonly steps: string[];
} {
    const measures: Measure[] = [];
    const steps: string[] = [];
    return {
        measure: (measure) => {
            measures.push(measure);
        },
        measures,
        step: (name) => {
            steps.push(name);
        },
        steps,
    };
}
