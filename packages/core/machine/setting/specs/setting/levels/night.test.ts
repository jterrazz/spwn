import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { reply } from '../../../__tests__/setting/answers.ts';
import { fleet } from '../../../__tests__/setting/fleet.ts';

describe('night', () => {
    test('an unwatched command can write locally but cannot change or refresh a shared choice', async () => {
        // Given - no one is present to confirm a fleet change
        const { mac, values } = fleet();
        mac.commandContext = withheld(background());

        // When - attempt a shared write and a retry, then set the local time zone
        const change = await mac.command('settings', 'set', 'timezone', 'utc', '--all');
        const refresh = await mac.command('settings', 'refresh', 'timezone');
        const levels = reply(await mac.command('settings', 'levels', 'timezone'));
        const local = reply(await mac.command('settings', 'set', 'timezone', 'utc'));
        const stored = {
            local: await values.get('This Mac', 'timezone'),
            dev: await values.get('dev', 'timezone'),
            lab: await values.get('lab', 'timezone'),
        };

        // Then - both refusals leave the fleet unset and the later write lands only here
        expect(change).toStrictEqual([2, '', 'setting.level-unwatched: settings']);
        expect(refresh).toStrictEqual([2, '', 'setting.level-unwatched: settings']);
        expect(levels).toStrictEqual({
            exit: 0,
            error: '',
            body: {
                settings: [
                    {
                        name: 'timezone',
                        devices: [{ device: 'This Mac' }],
                        machines: [
                            { machine: 'This Mac', device: 'This Mac', from: 'none' },
                            { machine: 'dev', device: 'This Mac', from: 'none' },
                            { machine: 'lab', device: 'This Mac', from: 'none' },
                        ],
                    },
                ],
            },
        });
        expect(local).toStrictEqual({
            exit: 0,
            error: '',
            body: { machine: 'This Mac', name: 'timezone', value: 'utc', effect: 'kept' },
        });
        expect(stored).toStrictEqual({
            local: ['utc', true],
            dev: ['', false],
            lab: ['', false],
        });
    });
});
