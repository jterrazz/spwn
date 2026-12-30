import { mark } from '../../../../../extension/display.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';

const twoBuilds =
    '{"compatible":false,"says":"The engine and this app are of two builds. Nothing is read until they match: quit Spwn and open it again."}\n';

describe('judge', () => {
    test('testTheEngineJudgesAFaceByTheMarkOfTheSurfaceItIsBuiltAgainst', async () => {
        // Given - the engine over no machinery, asked as a face asks it, and the mark of a surface one letter away
        const core = over({ started: { pid: 0, since: '', socket: '' } }, {});
        const program = new Program({ calls: core.calls, name: 'spwn' });
        const judged = async (built: string): Promise<readonly [number, string, string]> =>
            await program.told(background(), ['engine', 'judge', '--mark', built]);
        const other = `${mark.slice(0, -1)}${mark.endsWith('0') ? '1' : '0'}`;

        // When - a face hands the mark of this build, another build's, the mark in capitals, a number and no word
        const told = [
            await judged(mark),
            await judged(other),
            await judged(mark.toUpperCase()),
            await judged('39'),
            await judged(''),
        ];

        // Then - this build's alone is read; every other is of two builds, none older, none refused as no mark
        expect(/^sha256:[0-9a-f]{64}$/u.test(mark)).toBe(true);
        expect(told).toStrictEqual([
            [0, '{"compatible":true}\n', ''],
            [0, twoBuilds, ''],
            [0, twoBuilds, ''],
            [0, twoBuilds, ''],
            [
                0,
                `${JSON.stringify({ compatible: false, says: 'No build mark was supplied. Run engine judge --mark with the extension surface mark of the app to check compatibility.' })}\n`,
                '',
            ],
        ]);
    });
});
