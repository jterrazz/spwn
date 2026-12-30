import { reply, timezones } from '../../../__tests__/setting/answers.ts';
import { fleet } from '../../../__tests__/setting/fleet.ts';

describe('file', () => {
    test('a Machinefile wins before its plan lands and stays untouched', async () => {
        // Given - the Machinefile of dev already asks for Paris
        const { mac, files, values } = fleet();
        files.set('dev', '{"timezone":"paris"}');

        // When - set UTC for the whole fleet and read the choices back
        const change = reply(await mac.command('settings', 'set', 'timezone', 'utc', '--all'));
        const levels = reply(await mac.command('settings', 'levels', 'timezone'));
        const stored = await values.get('dev', 'timezone');

        // Then - only the other machines change and dev still inherits Paris from its file
        expect(change).toStrictEqual({
            exit: 0,
            error: '',
            body: {
                name: 'timezone',
                value: 'utc',
                machine: 'This Mac',
                effect: 'kept',
                machines: [
                    { machine: 'This Mac', status: 'set' },
                    { machine: 'dev', status: 'unchanged' },
                    { machine: 'lab', status: 'set' },
                ],
            },
        });
        expect(levels).toStrictEqual({
            exit: 0,
            error: '',
            body: timezones({
                machine: 'dev',
                device: 'This Mac',
                from: 'machine',
                value: 'paris',
                resolved: 'paris',
            }),
        });
        expect(stored).toStrictEqual(['', false]);
        expect(files.get('dev')).toBe('{"timezone":"paris"}');
    });
});
