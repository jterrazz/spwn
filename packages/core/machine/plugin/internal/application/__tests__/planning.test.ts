import { machineOf } from '../../../../../extension/__tests__/support/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Library, Records } from '../gateway/gateway.ts';
import { installs } from '../planning.ts';

describe('planning', () => {
    test('a dependency plan needs no record writer and never asks for the administrator port', async () => {
        // Given - a read-only inventory and a plugin that needs a second plugin
        const base = machineOf();
        const machine = { ...base, facts: () => ({ ...base.facts(), system: 'linux' }) };
        const library: Library = {
            pack: async () => {
                await Promise.resolve(undefined);
            },
            plugins: async () => await Promise.resolve(['tools', 'base']),
            plugin: async (_, name) => {
                const requires = name === 'tools' ? ['base'] : [];
                return await Promise.resolve([
                    { internal: false, requires, summary: name },
                    true,
                    name,
                    name,
                ] as const);
            },
        };
        const records: Pick<Records, 'of'> = {
            of: async () => await Promise.resolve([[], []] as const),
        };
        const sources = {
            library,
            records,
            get root(): never {
                throw new Error('an install preview cannot ask for administrator access');
            },
            wait: undefined,
        };

        // When - resolve the installation without executing it
        const plan = await installs(background(), sources, machine, {
            fetches: false,
            named: ['tools'],
            records: [],
            wanted: ['tools'],
        });

        // Then - dependencies come first and neither declaration schedules an installation
        expect(plan.needed).toStrictEqual(['base', 'tools']);
        expect(plan.acts).toStrictEqual([]);
        expect(plan.records).toStrictEqual([]);
    });
});
