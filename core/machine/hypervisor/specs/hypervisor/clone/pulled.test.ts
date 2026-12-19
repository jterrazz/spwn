import type { Command } from '../../../../../engine/system/contract/local.ts';
import { progressingOn } from '../../../../../kernel/call/progress.ts';
import type { Measure } from '../../../../../kernel/call/progress.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Said } from '../../__setup__/runner.adapter.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { land } from '../__setup__/landing.adapter.ts';
import { none, told } from '../__setup__/told.ts';

// value: what the real `tart clone` 2.42.0 printed on its output, a pipe and no terminal, as it pulled the ubuntu image
// pinned by its digest into an empty TART_HOME, each chunk as it arrived (LA-L0, `toolkit/t0/la-l0-measure.txt`, H1,
// 2026-12-05): its two steps, then a whole percent alone on a line about once a second, then its last step. Its errors
// said nothing; it exited 0 after 21.45 s.
const recorded: readonly string[] = [
    'pulling manifest...\n',
    'pulling disk (3.1 GB compressed)...\n',
    ...[0, 4, 11, 17, 22, 27, 33, 40, 46, 52, 56, 63, 67, 74, 80, 86, 93, 98, 100].map(
        (percent) => `${String(percent)}%\n`,
    ),
    'pulling NVRAM...\n',
];

// value: the size the recorded pull said of its disk, in bytes, as the program writes it: 3.1 GB.
const recordedSize = 3_100_000_000;

const source =
    'ghcr.io/cirruslabs/ubuntu@sha256:acb335175e2af99d50a57d57d18e1369a90edff3e7e6badb097b5e84cfe3acd8';

// value: a `tart` whose clone says the chunks given on its output, then ends well; every other run as `none` answers.
function cloning(chunks: readonly string[]): (command: Command) => Said {
    return (command) =>
        command.args?.[0] === 'clone'
            ? { chunks, errors: '', exit: 0, output: chunks.join('') }
            : none(command);
}

// value: the measures a make of dev told, by a fetch of the registry's image or a clone of a guest of the folder, its
// clone saying the chunks given.
async function measured(
    verb: 'create' | 'fetch',
    chunks: readonly string[],
): Promise<readonly unknown[]> {
    const folder = await disk();
    const [technology] = told((command) => {
        land(folder, command);
        return cloning(chunks)(command);
    });
    technology.reads(folder.files);
    const measures: Measure[] = [];
    const context = progressingOn(background(), {
        measure: (measure) => {
            measures.push(measure);
        },
        step: () => undefined,
    });
    await (verb === 'fetch'
        ? technology.fetch(context, 'dev', source)
        : technology.create(context, 'dev', 'base'));
    return measures;
}

// value: the percent measures of a pull, in order, of the size given, none when the pull said none.
function percents(values: readonly number[], size?: number): readonly unknown[] {
    return values.map((value) =>
        size === undefined ? { kind: 'percent', value } : { kind: 'percent', size, value },
    );
}

// invariant: LONG-ACTIONS section 7 test 6: the measure of a fetch is read from what `tart clone` prints on a pipe as
// it pulls, as LA-L0 recorded it from the real program (H1: a whole percent alone on a line, after the line that says
// the disk's compressed size), and from nothing else: a clone that prints no percent measures nothing, never a guess.
describe('pulled', () => {
    test('testAFetchMeasuresTheWholePercentTartClonePrints: the recorded pull of ubuntu, replayed, measures each percent of its 3.1 GB, in order', async () => {
        // Given - the real `tart clone`'s output as LA-L0 recorded it, each chunk as it arrived
        // When - ubuntu is fetched by its digest
        const measures = await measured('fetch', recorded);

        // Then - each whole percent it printed is a measure, of the size its disk line said, and nothing else
        expect(measures).toStrictEqual(
            percents(
                [0, 4, 11, 17, 22, 27, 33, 40, 46, 52, 56, 63, 67, 74, 80, 86, 93, 98, 100],
                recordedSize,
            ),
        );
    });

    test('a pull whose lines arrive cut between chunks measures each percent once, whole', async () => {
        // Given - the recorded lines cut at places of their own: inside a word, inside a number, before an end of line
        const cut = [
            'pulling manifest...\npulling disk (3.',
            '1 GB compressed)...\n0',
            '%\n4%',
            '\n1',
            '1%\n100%\npulling NVRAM...\n',
        ];

        // When - ubuntu is fetched
        const measures = await measured('fetch', cut);

        // Then - each percent is measured once, as the whole lines say
        expect(measures).toStrictEqual(percents([0, 4, 11, 100], recordedSize));
    });

    test('a clone that prints no whole percent measures nothing: a warm cache, lines that are no whole percent, a guest of the folder', async () => {
        // Given - a warm cache's silent pull, lines that only look like a percent, and percents a local clone printed
        const looking = [
            'pulling disk (3.1 GB compressed)...\n',
            '50.5%\n',
            '150%\n',
            '7% done\n',
            '%\n',
            'x\n',
        ];

        // When - ubuntu is fetched by each, and dev is made from base by the last
        const said = [
            await measured('fetch', []),
            await measured('fetch', looking),
            await measured('create', recorded),
        ];

        // Then - none of them measured anything
        expect(said).toStrictEqual([[], [], []]);
    });

    test('a pull that never said its disk size measures its percents with no size', async () => {
        // Given - percent lines with no line of the disk before them
        // When - ubuntu is fetched
        const measures = await measured('fetch', ['pulling manifest...\n', '3%\n', '9%\n']);

        // Then - each percent is measured, with no size
        expect(measures).toStrictEqual(percents([3, 9]));
    });
});
