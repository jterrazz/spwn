import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { background, withCancel } from '../../../kernel/confirmation/context.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab, welcoming } from '../__setup__/steps.ts';

// value: how the words given ended, how many times they had the hypervisor list its machines, and how many commands
// they ran on one.
async function looks(on: Fleet, ...words: readonly string[]): Promise<readonly number[]> {
    const before = on.asked.length;
    const [exit] = await on.run(...words);
    const asked = on.asked.slice(before).map(([verb]) => verb);
    return [exit, ...['list', 'exec'].map((verb) => asked.filter((one) => one === verb).length)];
}

afterEach(settled);

describe('looked', () => {
    afterEach(released);

    test('a call that changes nothing lists the machines once and once more for each command it runs, and an act looks again', async () => {
        // Given - the composed core over dev, running, and lab, stopped, with a part that runs a command on a machine
        const on = await fleet(devAndLab, { extensions: [example()], guests: welcoming });

        // When - dev is read by the calls a person waits for, the start of lab is planned, then lab is deleted
        const read = [
            await looks(on, 'overview', 'read', '--on', 'dev'),
            await looks(on, 'needs', 'list', '--all'),
            await looks(on, 'machines', 'list'),
            await looks(on, 'machines', 'start', 'lab', '--plan'),
            await looks(on, 'example', 'read', '--on', 'dev'),
        ];
        const gone = await on.run('machines', 'delete', 'lab', '--confirm', 'lab');
        const after = await on.run('machines', 'list');

        // Then - each looked once, the first read of a check apart; the needs ran no command; and lab is gone
        expect(read).toStrictEqual([
            [0, 3, 1],
            [0, 1, 0],
            [0, 1, 0],
            [0, 1, 0],
            [0, 2, 1],
        ]);
        expect([gone[0], after]).toStrictEqual([
            0,
            [0, '{"machines":[{"id":"dev","name":"dev","state":"running","system":"linux"}]}', ''],
        ]);
    });

    test('a watch of the machines looks each time it answers: a machine deleted since is no longer told', async () => {
        // Given - the composed core over dev and lab, and its watch told once
        const on = await fleet(devAndLab);
        const watch = on.calls.find((one) => one.meta().name === 'machines.watch');
        const [context, cancel] = withCancel(background());
        const told: string[] = [];
        const answers = [Promise.withResolvers<undefined>(), Promise.withResolvers<undefined>()];
        const ended = watch?.invoke(context, '{}', (document) => {
            told.push(JSON.stringify(document));
            answers[told.length - 1]?.resolve(undefined);
        });
        await answers[0]?.promise;

        // When - lab is deleted while it watches
        await on.run('machines', 'delete', 'lab', '--confirm', 'lab');
        await answers[1]?.promise;
        cancel();
        await ended?.catch(() => undefined);

        // Then - the first answer holds lab, and the next does not
        expect([told[0]?.includes('lab'), told[1]?.includes('lab')]).toStrictEqual([true, false]);
    });
});
