import { caveat, setup } from '../../../__tests__/rules/calls.ts';

describe('override', () => {
    test('a guest choice survives rename and does not change the fleet or a replacement', async () => {
        // Given - two machines inherit an enabled rule
        const ids = new Map([
            ['lab', 'lab@1'],
            ['second', 'other@1'],
        ]);
        const { call } = setup(
            undefined,
            async (_context, machine) => await Promise.resolve(ids.get(machine) ?? ''),
        );
        await call('rules.enable', { rule: 'difference' });
        const result = await call(
            'rules.choose',
            { rule: 'difference', machine: 'lab', choice: 'off' },
            true,
        );
        ids.set('renamed', 'lab@1');
        ids.set('lab', 'lab@2');
        const choices = [];
        for (const machine of ['second', 'lab', 'renamed']) {
            const listed = await call('rules.list', { machine });
            choices.push(listed);
        }
        const reset = await call(
            'rules.choose',
            { rule: 'difference', machine: 'renamed', choice: 'inherit' },
            true,
        );
        // Then - only the original guest differs until reset
        expect(result).toMatchObject({ on: false, inherited: false });
        const inherited = {
            rules: [{ id: 'difference', on: true, inherited: true }, {}, {}, {}, {}, {}],
        };
        expect(choices).toMatchObject([
            inherited,
            inherited,
            { rules: [{ id: 'difference', on: false, inherited: false }, {}, {}, {}, {}, {}] },
        ]);
        expect(reset).toMatchObject({ on: true, inherited: true });
    });

    test.each(['old-benches', 'images'])(
        'a global %s approval never becomes guest consent',
        async (rule) => {
            // Given - an explicit host switch
            const { call } = setup(undefined, async () => await Promise.resolve('lab@1'));
            await call('rules.enable', { rule }, true);
            const listed = await call('rules.list', { machine: 'lab' });
            const refused = await call(
                'rules.choose',
                { rule, machine: 'lab', choice: 'on' },
                true,
            );
            // Then - the guest cannot inherit or enable automatic deletion
            const off = { on: false, caveat };
            expect(listed).toMatchObject({
                rules: [{}, {}, { id: 'old-benches', ...off }, {}, {}, { id: 'images', ...off }],
            });
            expect(refused).toBe('rules.fleet-only');
        },
    );

    test.each([
        ['ghost', 'on', 'rules.no-machine'],
        ['lab', 'maybe', 'rules.bad-choice'],
    ])(
        'a choice for %s that says %s is refused by what is wrong in it',
        async (machine, choice, code) => {
            // Given - one guest, and a rule it may choose for itself
            const { call } = setup(
                undefined,
                async (_context, name) => await Promise.resolve(name === 'lab' ? 'lab@1' : ''),
            );
            const refused = await call('rules.choose', { rule: 'security', machine, choice }, true);
            const listed = await call('rules.list', { machine: 'lab' });
            // Then - the refusal names what to change, and the guest keeps the fleet's rule
            expect(refused).toBe(code);
            expect(listed).toMatchObject({
                rules: [{}, { id: 'security', inherited: true }, {}, {}, {}, {}],
            });
        },
    );
});
