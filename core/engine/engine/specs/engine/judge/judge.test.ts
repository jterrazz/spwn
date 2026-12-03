import { api } from '../../../../../extension/display.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';

describe('judge', () => {
    test('testTheEngineJudgesAFaceByTheExtensionAPIItSpeaks', async () => {
        // Given - the engine over no space, asked as a face asks it
        const core = over({ started: { pid: 0, since: '', socket: '' } }, {});
        const program = new Program({ calls: core.calls, name: 'spwn' });
        const judged = async (speaks: string): Promise<readonly [number, string, string]> =>
            await program.told(background(), ['engine', 'judge', '--api', speaks]);

        // When - a face speaks its API, an older one, a newer one, and a number that is none
        const told = [
            await judged(String(api)),
            await judged(String(api - 1)),
            await judged(String(api + 1)),
            await judged('nineteen'),
        ];

        // Then - the same is compatible, another is told which side to update, and no number is refused
        expect(told).toStrictEqual([
            [0, '{"compatible":true}\n', ''],
            [
                0,
                `{"compatible":false,"says":"This app speaks extension API ${String(api - 1)}, older than the ${String(api)} the engine speaks. Nothing is read until they match: update the app."}\n`,
                '',
            ],
            [
                0,
                `{"compatible":false,"says":"The engine speaks extension API ${String(api)}, older than the ${String(api + 1)} this app speaks. Nothing is read until they match: update Spwn."}\n`,
                '',
            ],
            [2, '', 'engine.bad-api: nineteen'],
        ]);
    });
});
