import { settled } from '@spwn/test/double';

import { background } from '../../../kernel/confirmation/context.ts';
import { personAsked } from '../../../kernel/confirmation/known.ts';
import { released } from '../__setup__/machines.ts';
import { acting, asking, dev, readied, typed } from '../__setup__/remade.ts';

const context = background();
const tool = { machine: 'dev', plugin: 'tool' };

afterEach(settled);

// invariant: the word a person typed at a terminal is for the machine and the plan they read, in the composed engine.
describe('remade', () => {
    afterEach(released);

    test('every call that asks a person and names a machine is proved below', async () => {
        // Given - the contract of each call that asks, a rebuild being closed and an approval taken back whatever the machine
        const { on } = await dev();
        const free = new Set(['machines.rebuild', 'vault.revoke']);
        const naming = on.calls
            .map((one) => one.meta())
            .filter(({ confirms, inputs, knows }) => {
                const said = inputs.filter((one) => !one.switch);
                return (
                    confirms &&
                    said.some(
                        ({ help, name, on: selects }) =>
                            selects || name === knows || /\bmachine\b/u.test(`${name} ${help}`),
                    )
                );
            })
            .map(({ name }) => name)
            .filter((name) => !free.has(name));

        // Then - each has its input in the table
        expect(naming.toSorted()).toStrictEqual(Object.keys(asking));
    });

    test.each(Object.entries(asking))(
        'the answer to %s does nothing on a machine deleted and made again since',
        async (name, one) => {
            // Given - a person asked at a terminal, then the machine deleted and made again
            const { exits, on, remade, rooted, told } = await readied(one);
            const asked = await told(name, one.input, personAsked(context));
            exits.push(...(await remade(one.machine, one.stopped)));
            if (one.ready !== undefined) {
                const [again] = await on.run(...one.ready);
                exits.push(again);
            }
            const before = [on.asked.length, rooted.length];
            const rows = await on.rows();

            // When - the word they typed, or their yes, comes back
            const refused = await told(name, one.input, typed(asked.seen, one.word ?? ''));

            // Then - it is asked again, saying why, and the new machine was handed nothing
            expect(new Set(exits)).toStrictEqual(new Set([0]));
            expect(asked.seen).toMatch(/^kept:[0-9a-f]{16}\.[0-9a-f]{16}$/u);
            expect([refused.code, refused.seen === asked.seen]).toStrictEqual([
                'confirmation.changed',
                false,
            ]);
            expect(refused.subject).toStartWith(
                `${one.machine ?? 'dev'} is another machine now, made under that name since; `,
            );
            const handed = [acting(on.asked.slice(before[0])), rooted.slice(before[1])];
            expect([...handed, await on.rows()]).toStrictEqual([[], [], rows]);
        },
    );

    test.each([
        ['plugins.install', 'install tool (2.0) with apt'],
        ['plugins.update', 'the installed copy changed'],
        ['plugins.remove', 'the installed copy changed'],
    ])('the word typed to %s stands for the plan it was typed to', async (name, now) => {
        // Given - a person asked at a terminal, then the package of the plugin is of another version
        const { on, rooted, told, world } = await dev();
        const [ready] =
            name === 'plugins.install'
                ? [0]
                : await on.run('plugins', 'install', 'tool', '--on', 'dev', '--confirm', 'tool');
        const asked = await told(name, tool, personAsked(context));
        const again = await told(name, tool, personAsked(context));
        world.version = '2.0';
        const before = [rooted.length, JSON.stringify(await on.rows())] as const;

        // When - the word they typed comes back
        const refused = await told(name, tool, typed(asked.seen, 'tool'));

        // Then - it is asked again, saying the plan as it is now, and nothing was run as root or written
        expect([ready, again]).toStrictEqual([0, asked]);
        expect(refused.code).toBe('confirmation.changed');
        expect([asked.subject.includes(now), refused.subject.includes(now)]).toStrictEqual([
            false,
            true,
        ]);
        expect([rooted.length, JSON.stringify(await on.rows())]).toStrictEqual([...before]);
    });
});
