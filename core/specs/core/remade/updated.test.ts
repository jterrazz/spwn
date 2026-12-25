import { settled } from '@spwn/test/double';

import { isPlan } from '../../../kernel/call/foreseen.ts';
import { planning } from '../../../kernel/call/planning.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import { dev, typed } from '../__setup__/remade.ts';

const context = background();
const tool = { machine: 'dev', plugin: 'tool' };
const installs = ['plugins', 'install', 'tool', '--on', 'dev', '--confirm', 'tool'];
const lists = 'dev: apt-get update -qq';
const moved = 'dev: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove --only-upgrade';

afterEach(settled);

// value: dev with `tool` at 1.0 while apt has 1.1, and the plan of its update, as the window reads it.
async function outdated() {
    const ground = await dev();
    const [exit] = await ground.on.run(...installs);
    ground.world.held = '1.0';
    ground.world.version = '1.1';
    const call = ground.on.calls.find((one) => one.meta().name === 'plugins.update');
    const planned = async (input: object = tool) => {
        const plan = await call?.invoke(planning(context), JSON.stringify(input));
        return isPlan(plan) ? plan : { steps: [], writes: [] };
    };
    const before = ground.rooted.length;
    return { ...ground, exit, planned, ran: () => ground.rooted.slice(before) };
}

// invariant: the word the window gives to an update is for the versions and the machine its plan was read on.
describe('updated', () => {
    afterEach(released);

    test('the word given with the mark of a plan runs that plan', async () => {
        // Given - the plan of the update of a tool behind, read twice
        const { exit, planned, ran, told } = await outdated();
        const [plan, again] = [await planned(), await planned()];

        // When - the word comes back with its mark
        const done = await told('plugins.update', tool, typed(plan.seen ?? '', 'tool'));

        // Then - it is the same mark twice, and the step it said ran alone
        expect([exit, again]).toStrictEqual([0, plan]);
        expect(plan.seen).toMatch(/^[0-9a-f]{16}$/u);
        expect(plan.steps.at(-1)).toBe('tool: update tool (1.1) with apt for tool, as root');
        expect(done.code).toBe('ran');
        expect(ran()).toStrictEqual([lists, `${moved} tool=1.1`]);
    });

    test('a newer version out since is asked again, and nothing ran', async () => {
        // Given - the plan of an update to 1.1, then 1.2 out
        const { planned, ran, told, world } = await outdated();
        const plan = await planned();
        world.version = '1.2';

        // When - the word comes back with the mark of the first
        const refused = await told('plugins.update', tool, typed(plan.seen ?? '', 'tool'));
        const now = await planned();

        // Then - it is refused with the plan as it is now, and its mark
        expect(refused).toStrictEqual({
            code: 'confirmation.changed',
            seen: now.seen ?? '',
            subject: now.steps.join('; '),
        });
        expect(refused.subject).toEndWith('tool: update tool (1.2) with apt for tool, as root');
        expect(ran()).toStrictEqual([]);
    });

    test('a newer version out once the word is judged is not the one that runs', async () => {
        // Given - the plan of an update to 1.1, and 1.2 out as soon as the versions were read once more
        const { planned, ran, told, world } = await outdated();
        let reads = 0;
        let bound = Number.POSITIVE_INFINITY;
        Object.defineProperty(world, 'version', {
            get: () => {
                reads += 1;
                return reads > bound ? '1.2' : '1.1';
            },
        });
        const plan = await planned();
        bound = reads * 2;

        // When - the word comes back with the mark of the plan
        const done = await told('plugins.update', tool, typed(plan.seen ?? '', 'tool'));

        // Then - it is planned once, so the version judged is the one refused as gone, and the new one never ran
        expect(done.code).toBe('plugins.no-such-package');
        expect(done.subject).toContain('at 1.2, not at the 1.1 the plan showed');
        expect(ran()).toStrictEqual([lists]);
    });

    test('a tool moved since from the version shown is asked again', async () => {
        // Given - the plan of 1.0 to 1.2, then a script moved the tool to 1.1 while 1.2 was away
        const { planned, ran, told, world } = await outdated();
        world.version = '1.2';
        const plan = await planned();
        world.version = '1.1';
        const between = await told('plugins.update', tool, typed('', 'tool'));
        world.version = '1.2';
        const now = await planned();
        const before = ran().length;

        // When - the word comes back with the mark of the first
        const refused = await told('plugins.update', tool, typed(plan.seen ?? '', 'tool'));

        // Then - the steps read the same, and the word given for 1.0 moves nothing from 1.1
        expect([between.code, now.steps]).toStrictEqual(['ran', plan.steps]);
        expect([refused.code, refused.seen]).toStrictEqual([
            'confirmation.changed',
            now.seen ?? '',
        ]);
        expect(ran().slice(before)).toStrictEqual([]);
    });

    test('a machine made again since is asked again, and nothing ran', async () => {
        // Given - the plan of an update, then the machine deleted and made again, with the same tool as far behind
        const { on, planned, remade, rooted, told, world } = await outdated();
        const plan = await planned();
        world.held = undefined;
        world.version = '1.0';
        const exits = await remade();
        rooted.length = 0;
        const [again] = await on.run(...installs);
        world.held = '1.0';
        world.version = '1.1';
        const now = await planned();
        const before = rooted.length;

        // When - the word comes back with the mark of the first machine
        const refused = await told('plugins.update', tool, typed(plan.seen ?? '', 'tool'));

        // Then - the plan reads the same, its mark does not, and nothing ran on the new one
        expect([...exits, again]).toStrictEqual([0, 0, 0, 0, 0]);
        expect(now.steps).toStrictEqual(plan.steps);
        expect([refused.code, refused.seen]).toStrictEqual([
            'confirmation.changed',
            now.seen ?? '',
        ]);
        expect(rooted.slice(before)).toStrictEqual([]);
    });

    test('a word with no mark, as a script gives it, runs as it is', async () => {
        // Given - a tool behind, and no plan read
        const { ran, told } = await outdated();

        // When - the name is given alone
        const done = await told('plugins.update', tool, typed('', 'tool'));

        // Then - it runs
        expect(done.code).toBe('ran');
        expect(ran()).toStrictEqual([lists, `${moved} tool=1.1`]);
    });
});
