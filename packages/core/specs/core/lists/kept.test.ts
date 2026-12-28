import { activity } from '@spwn/extensions/activity';
import { settled } from '@spwn/test/double';

import { background } from '../../../kernel/confirmation/context.ts';
import { crashed, sizedAll } from '../__setup__/kept.ts';
import { fleet, released } from '../__setup__/machines.ts';

afterEach(settled);

// value: what a Linux guest answers to a sample, each part closed by its mark.
const sample = [
    'Linux\n\n== kernel 0',
    '1.00 1.00 1.00 1/9 9\n\n== load 0',
    '4\n\n== processors 0',
    'MemTotal: 8192 kB\nMemAvailable: 4096 kB\n\n== memory 0',
    'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 1024 512 512 50% /\n\n== root 0',
    '',
].join('\n');

describe('kept', () => {
    afterEach(released);

    test('the last samples of a machine are answered with their time and start no program, and a guest that changed is looked at again', async () => {
        // Given - dev running with one sample kept, and the machines listed once, as a window opens
        const laid = [{ name: 'dev', running: true }];
        const on = await fleet(laid, {
            extensions: [activity()],
            guests: { answers: () => ({ errors: '', exit: 0, output: sample }) },
        });
        sizedAll(on, laid);
        const asking = async (name: string, input: object): Promise<string> => {
            const call = on.calls.find((one) => one.meta().name === name);
            return JSON.stringify(await call?.invoke(background(), JSON.stringify(input)));
        };
        await asking('engine.beat', { machine: 'dev' });
        await asking('machines.list', {});
        const before = on.asked.length;

        // When - its activity is asked, then over a day once it stopped with no act of Spwn, which its files say
        const said = await asking('activity.show', { machine: 'dev' });
        const cost = on.asked.length - before;
        crashed(on, 'dev');
        sizedAll(on, laid);
        const stopped = await asking('activity.show', { machine: 'dev', span: '24h' });

        // Then - the first ran nothing, and the second looked once and said it stopped, with its sample and no now
        expect(said).toMatch(/"samples":\[\{"at":"\d{4}-/u);
        expect(said).toContain('"now":25,');
        expect(stopped).toMatch(
            /^\{"machine":"dev","span":"24h","stopped":true,"system":"linux","cores":4,"peak":25,"mean":25,"samples":\[\{"at":"[^"]+","system":"linux","cores":4,"busy":25,.*\}\],"rates":\[\],"limit":90\}$/u,
        );
        expect(cost).toBe(0);
        expect(on.asked.slice(before).map(([verb = '']) => verb)).toStrictEqual(['list']);
    });
});
