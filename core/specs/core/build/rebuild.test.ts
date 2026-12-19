import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { historyOf } from '../../../extension/bind.ts';
import { Program } from '../../../kernel/command/command.ts';
import { forRebuild } from '../../../machine/image/composition.ts';
import { creationOf, keys, own } from '../../../machine/machine/composition.ts';
import { rebuilding } from '../../../machine/machine/specs/__setup__/rebuilding.ts';
import { compose, declared, forFleet } from '../../../machine/machinefile/composition.ts';
import type { Bake } from '../../../machine/machinefile/composition.ts';
import { followed, follows } from '../../../machine/machinefile/contract/documents.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';

afterEach(settled);
describe('rebuild', () => {
    afterEach(released);

    test('the followed file and nightly hour stay with the creation while upkeep sees a new disk', async () => {
        // Given - the composed core records a nightly follow beside the original machine
        const { host, context, shelf, technology } = rebuilding();
        const files: { reader?: Bake } = {};
        const on = await fleet([{ name: 'dev', running: false }], {
            planted: await shelf.all(context),
            besides: (project, given) => {
                const open = given.open(compose(project, keys(), undefined));
                files.reader = { project, open, keys: keys(), library: undefined, root: undefined };
                return {};
            },
        });
        const { reader } = files;
        if (!reader || !host.volume) {
            throw new Error('missing machine inputs');
        }
        lay(join(on.project, 'dev.yaml'), 'image: base\n');
        const hour = ['--nightly', '03:15'];
        const follow = await on.run('machinefile', 'follow', '--on', 'dev', 'dev.yaml', ...hour);
        const creation = creationOf(on.shelf);
        const initial = await creation(context, 'dev');
        const machines = own({
            open: host.open,
            shelf: on.shelf,
            clock: host.clock,
            volume: host.volume,
            rebuildImages: forRebuild(on.shelf, host.open),
            machinefiles: forFleet(reader).instances,
            declared: declared(reader.project, reader.open),
        });
        const program = new Program({ calls: machines.calls, name: 'spwn' });
        const command = ['machines', 'rebuild', 'dev', '--confirm', 'dev'];
        const result = await program.told(context, command);
        const history = await historyOf(
            followed,
            context,
            await reader.open(context, 'dev'),
            follows,
        );
        const [row] = await machines.benches.inspect(
            context,
            async () => await Promise.resolve(new Set<string>()),
        );
        const guest = await technology.identity(context, 'dev');
        const latest = await creation(context, 'dev');
        // Then - rebuilding neither follows again nor loses the hour, and the bench still has a proof
        expect([follow[2], result[2]]).toStrictEqual(['', '']);
        expect(latest).toBe(initial);
        expect(history).toStrictEqual([{ file: 'dev.yaml', nightly: '03:15' }]);
        expect(row).toMatchObject({ guest, manual: false, ephemeral: true, stopped: true });
    });
});
