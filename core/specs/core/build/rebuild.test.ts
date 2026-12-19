import { historyOf, remember } from '../../../extension/bind.ts';
import { Program } from '../../../kernel/command/command.ts';
import { creationOf, keys, over } from '../../../machine/machine/composition.ts';
import { rebuilding } from '../../../machine/machine/specs/__setup__/rebuilding.ts';
import { compose, declared, forFleet } from '../../../machine/machinefile/composition.ts';
import { followed, follows } from '../../../machine/machinefile/contract/documents.ts';
import {
    machineOf,
    projectOf,
} from '../../../machine/machinefile/specs/machinefile/__setup__/proofs.ts';

describe('rebuild', () => {
    test('the followed file and nightly hour stay with the creation while upkeep sees a new disk', async () => {
        // Given - the production readers and a history scoped to the original creation
        const { host, context, shelf, technology } = rebuilding();
        const project = await projectOf({ 'dev.yaml': 'image: base\n' });
        const file = compose(project.files, keys(), undefined);
        const creation = creationOf(shelf);
        const initial = await creation(context, 'dev');
        const machine = machineOf('dev', file);
        const open = async (given: typeof context, name: string) => {
            const id = await creation(given, name);
            if (id !== initial) {
                throw new Error('the creation changed');
            }
            return machine;
        };
        const before = { file: 'dev.yaml', nightly: '03:15' };
        await remember(context, machine, follows, before);
        const { instances } = forFleet({
            open,
            project: project.files,
            library: undefined,
            keys: keys(),
            root: undefined,
        });
        const machinefiles = { ...instances, declared: declared(project.files, open) };
        const { calls } = over(host, [], { machinefiles });
        const program = new Program({ calls, name: 'spwn' });
        const result = await program.told(context, [
            'machines',
            'rebuild',
            'dev',
            '--confirm',
            'dev',
        ]);
        const history = await historyOf(followed, context, await open(context, 'dev'), follows);
        const [row] = await host.benches.inspect(
            context,
            async () => await Promise.resolve(new Set<string>()),
        );
        const guest = await technology.identity(context, 'dev');
        // Then - rebuilding neither follows again nor loses the hour, and the bench still has a proof
        expect(result[2]).toBe('');
        expect(history).toStrictEqual([before]);
        expect(row).toMatchObject({ guest, manual: false, ephemeral: true, stopped: true });
    });
});
