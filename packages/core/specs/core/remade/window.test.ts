import { settled } from '@spwn/test/double';

import { background } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import { acting, asking, dev, typed } from '../__setup__/remade.ts';

const context = background();

afterEach(settled);

// invariant: a yes given in the window is for the machine it read, whatever the plan says of the one there now.
describe('window', () => {
    afterEach(released);

    test.each([
        ['machinefile.apply', asking['machinefile.apply']?.input ?? {}, ''],
        ['machinefile.apply', { ...asking['machinefile.apply']?.input, remove: 'true' }, 'dev'],
        ['machinefile.follow', { machine: 'dev', machinefile: 'kit' }, ''],
        ['rules.choose', { choice: 'on', machine: 'dev', rule: 'difference' }, ''],
        ['settings.refresh', { machine: 'dev', name: 'welcome' }, ''],
        ['settings.set', { machine: 'dev', name: 'welcome', value: 'on' }, ''],
        ['settings.unset', { machine: 'dev', name: 'welcome' }, ''],
    ])(
        'the yes the window gives to %s with the mark of dev is for that dev alone',
        async (name, input, word) => {
            // Given - the mark the window read of dev, one other machine made since under its name, and the mark of that one
            const { on, remade, told } = await dev();
            const mark = async (): Promise<string> => {
                const show = on.calls.find((one) => one.meta().name === 'machines.show');
                const shown = JSON.stringify(await show?.invoke(context, '{"name":"dev"}'));
                return /"seen":"(?<mark>[0-9a-f]{16})"/u.exec(shown)?.groups?.mark ?? '';
            };
            const seen = await mark();
            const [set] = await on.run('settings', 'set', 'welcome', 'on', '--on', 'dev');
            const exits = [set, ...(await remade())];
            const [again] = await on.run('settings', 'set', 'welcome', 'on', '--on', 'dev');
            exits.push(again);
            const before = on.asked.length;

            // When - the yes comes with the first mark, then with the second
            const refused = await told(name, input, typed(seen, word));
            const handed = acting(on.asked.slice(before));
            const ran = await told(name, input, typed(await mark(), word));

            // Then - the first did nothing, and the second is heard
            expect([new Set(exits), handed]).toStrictEqual([new Set([0]), []]);
            expect([refused.code, refused.subject]).toStrictEqual([
                'confirmation.changed',
                'dev changed since it was shown',
            ]);
            expect(ran.code).toBe('ran');
        },
    );
});
