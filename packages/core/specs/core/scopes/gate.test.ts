import { settled } from '@spwn/test/double';

import { lookingOnly } from '../../../engine/engine/contract/scoped.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import { asking, dev } from './__setup__/asking.ts';
import { inputs } from './__setup__/planted.ts';
import { applied, guards, kept, lay, looks, manages, scoped, uses } from './__setup__/scoped.ts';

afterEach(settled);

const pair = [
    { name: 'dev', running: false },
    { name: 'lab', running: false },
];

describe('gate', () => {
    afterEach(released);

    test('a machine nobody gave a scope reads the machines and does nothing to them', async () => {
        // Given - dev, whose file says nothing of scopes
        const on = await scoped('poem: hello\n', pair);
        const { calls } = asking(on);

        // When - it lists, then asks for what each of the other scopes opens
        const listed = await calls('machines.list');
        const started = await calls('machines.start', { name: 'lab' });
        const made = await calls('machines.create', { image: 'base', name: 'new' });

        // Then - it reads, and each refusal says the scope, where it is written and whom to ask
        expect(listed).toContain('"id":"lab"');
        expect(started).toBe(
            'engine.scope-missing: machines start: dev needs machines:use: the machine that asks was not given the scope this needs: ask the owner of this Mac to add that scope under `spwn: scopes` in the Machinefile this machine follows, and to apply it',
        );
        expect(made).toContain('dev needs machines:manage');
    });

    test.each([
        ['machines:view', looks, [false, false]],
        ['machines:use', uses, [true, false]],
        ['machines:manage', manages, [true, true]],
    ])('%s opens what it says and nothing above', async (_scope, text, opens) => {
        // Given - dev with that scope
        const on = await scoped(text, pair);
        await applied(on);
        const { calls } = asking(on);

        // When - it asks a call of use, then one of manage
        const answers = [
            await calls('machines.start', { name: 'lab' }),
            await calls('images.list'),
        ];

        // Then - each answers only from its scope up
        expect(answers.map((one) => !one.includes('engine.scope-missing'))).toStrictEqual(opens);
    });

    test('a machine that may only look is refused every call above view, whatever scope is stored', async () => {
        // Given - dev may manage, and asks as the door lets it, where it may only look
        const on = await scoped(manages, pair);
        await applied(on);
        const before = await kept(on);
        const { calls } = asking(on);
        const needs = on.calls.flatMap((one) => {
            const { name, scope } = one.meta();
            return typeof scope === 'object' && scope.needs !== 'machines:view'
                ? [{ name, needs: scope.needs }]
                : [];
        });

        // When - it asks each call that needs more, then to look
        const opened: string[] = [];
        for (const one of needs) {
            const said = await calls(one.name, inputs[one.name], lookingOnly(background()));
            opened.push(...(said.includes(`dev needs ${one.needs}: `) ? [] : [one.name]));
        }
        const listed = await calls('machines.list', {}, lookingOnly(background()));

        // Then - each says the scope it lacks, nothing ran, and the look is answered
        expect(needs.length).toBeGreaterThan(10);
        expect(opened).toStrictEqual([]);
        expect(listed).toContain('"id":"lab"');
        await expect(kept(on)).resolves.toStrictEqual(before);
    });

    test('the scope is read at each call, so one withdrawn refuses the next', async () => {
        // Given - dev may use the machines, and did
        const on = await scoped(uses, pair);
        await applied(on);
        const { calls } = asking(on);
        const before = await calls('machines.start', { name: 'lab' });

        // When - its file no longer says so
        lay(on, 'poem: hello\n');
        await applied(on);

        // Then - the next call is refused
        expect(before).toContain('"id":"lab"');
        await expect(calls('machines.stop', { machine: 'lab' })).resolves.toContain(
            'engine.scope-missing',
        );
    });

    test('a creation this Mac does not know is refused, whatever its name', async () => {
        // Given - dev may manage, and a caller that was another dev
        const on = await scoped(manages, pair);
        await applied(on);
        const before = asking(on, { ...dev, creation: 'dev@20250101T000000Z' });
        const gone = asking(on, { creation: 'old@20250101T000000Z', id: 'old' });

        // When - each only looks
        const answers = [await before.calls('machines.list'), await gone.calls('machines.list')];

        // Then - neither is answered
        expect(answers.map((one) => one.includes('engine.unknown-asker'))).toStrictEqual([
            true,
            true,
        ]);
    });

    test('with every scope, a machine neither changes itself, nor touches a protected one or the Mac', async () => {
        // Given - dev may manage and is protected
        const on = await scoped(manages + guards, pair);
        await applied(on);
        const before = await kept(on);
        const { calls } = asking(on);
        const lab = asking(on, { creation: 'lab@20261130T000000Z', id: 'lab' });

        // When - it asks each, and lab asks for more than it has
        const itself = [
            await calls('machines.edit', { cpus: '2', machine: 'dev' }),
            await calls('machines.delete', { name: 'dev' }),
        ];
        const mac = await calls('machines.stop', { machine: 'this-mac' });
        const nobody = await calls('machines.stop', { machine: 'nobody' });
        const applies = await calls('machinefile.apply', { machine: 'lab', machinefile: 'x.yaml' });
        const looked = await lab.calls('machines.delete', { name: 'dev' });

        // Then - none ran
        expect(itself.every((one) => one.includes('engine.on-itself'))).toBe(true);
        expect(mac + nobody).toMatch(/machine\.no-machine.*machine\.no-machine/u);
        expect(applies).toContain('engine.mac-only');
        expect(looked).toContain('engine.scope-missing');
        await expect(kept(on)).resolves.toStrictEqual(before);
    });
});
