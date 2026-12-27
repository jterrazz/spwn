import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { strict } from '../../../packages/core/extension/strict.ts';
import { background } from '../../../packages/core/kernel/confirmation/context.ts';
import { compose } from '../../../packages/core/machine/machinefile/composition.ts';
import { applies, plan } from '../../../packages/core/machine/machinefile/contract/documents.ts';
import { plan as page } from '../../../packages/core/machine/machinefile/internal/infrastructure/page/plan.ts';
import {
    machineOf,
    projectOf,
    shownDigest,
} from '../../../packages/core/machine/machinefile/specs/machinefile/__setup__/proofs.ts';
import { compose as settings } from '../../../packages/core/machine/setting/composition.ts';
import { Block } from '../../../packages/core/plugin/block.ts';
import { Effect } from '../../../packages/core/plugin/plugin.ts';

describe('withheld', () => {
    afterEach(settled);

    test.each(['large', 'unsafe'])(
        'a %s hunk is withheld from every field but still runs',
        async (kind) => {
            // Given - an actual block whose argument cannot be shown
            const value = `withheld-words${kind === 'large' ? 'x'.repeat(4096) : '\u202E'}`;
            const project = await projectOf();
            const home = await projectOf();
            const motd = new Effect({
                name: 'motd',
                summary: 'The greeting.',
                blocks: (text) => [
                    new Block({ comment: '#', file: '.motd', lines: [text], mode: 0o600 }),
                ],
            });
            const part = settings(project.files, [motd], {
                homes: async () => await Promise.resolve(home.files),
            });
            const dev = machineOf('dev', compose(project.files, part.keys ?? [], undefined));
            const call = async (name: string, ...args: string[]) =>
                await dev.command('machinefile', name, '--on', 'dev', 'Machinefile', ...args);
            const lay = (text: string) => {
                project.lay('Machinefile', JSON.stringify({ settings: { motd: text } }));
            };
            lay(value);
            const [, answer] = await call('plan');
            const { digest } = strict(answer, plan);
            const diff = await call('diff', '--files');
            const preview = await call('apply', '--yes');
            lay(`${value}changed`);
            const changed = await call('apply', '--yes', '--seen', digest);
            lay(value);
            const applied = await call('apply', '--yes', '--seen', digest);
            const landed = readFileSync(join(home.root, '.motd'), 'utf8');
            const history = await dev.history(background(), applies);
            project.lay('Machinefile', '{}');
            const removal = await call('apply', '--remove', '--confirm', 'dev');

            // Then - all visible representations are safe and the original bytes landed
            expect([
                diff[0],
                changed[2].split(':')[0],
                applied[0],
                shownDigest(preview[2]),
                history,
            ]).toStrictEqual([
                0,
                'machinefile.plan-changed',
                0,
                digest,
                ['{"file":"Machinefile","keys":{"settings":{"motd":""}}}'],
            ]);
            expect(landed).toContain(`\n${value}\n`);
            expect(
                JSON.stringify([answer, page(answer), diff, preview, applied, history, removal]),
            ).not.toContain('withheld-words');
            expect(removal[2]).toContain('take back motd');
            expect(diff[1]).toContain('managed text');
        },
    );
});
