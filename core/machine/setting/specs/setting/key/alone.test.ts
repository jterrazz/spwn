import { settled } from '@spwn/test/double';
import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { doorOf, fails, motd, overwrite, read, seed } from '../__setup__/proofs.ts';
import { Store } from '../__setup__/shelf.adapter.ts';

const context = background();
const root = async () => await Promise.reject(new Error('no root'));
const block = (text: string): string =>
    `# >>> spwn setting motd >>>\n${text}\n# <<< spwn setting motd <<<\n`;

// value: each way the home of a machine refuses a block, what the file holds then, and words of its way out.
const refusals = [
    ['edited', `outside\n${block('his')}`, 'settings unset motd --on dev'],
    ['deleted', 'outside\n', 'settings unset motd --on dev'],
    ['damaged', '# >>> spwn setting motd >>>\n', 'mend or delete the marker lines'],
    ['no text', 'a\u0000b', 'moving the file aside'],
] as const;

async function fixture() {
    const home = seed({ '.motd': 'outside\n' });
    const store = new Store({ name: 'timezone', values: [] });
    const part = over(store, store, doorOf(home), [motd]);
    const dev = newMachine('dev', part);
    const key = part.keys?.[0];
    const plan = async (wanted: object, ...gone: string[]): Promise<Prepared> => {
        const prepared = await key?.prepare?.(context, dev, JSON.stringify(wanted), gone);
        if (prepared === undefined) {
            throw new Error('missing settings key');
        }
        return prepared;
    };
    await dev.command('settings', 'set', '--on', 'dev', 'motd', 'hi');
    const kept = async () => [await store.get('dev', 'motd'), await store.get('dev', 'timezone')];
    return { home, kept, plan };
}

describe('alone', () => {
    afterEach(settled);

    test.each(refusals)(
        'a setting the home refuses (%s) fails alone, and the others of the file are set',
        async (_kind, text, way) => {
            // Given - a kept block the machine no longer lets Spwn change, and a file that asks two settings
            const { home, kept, plan } = await fixture();
            overwrite(home, '.motd', text);
            const planned = await plan({ motd: 'bye', timezone: 'utc' });
            const [did, failed] = (await planned.carry?.(context, root)) ?? [];

            // Then - the plan shows it cannot, the other lands, and the failure says the file and the way out
            expect(planned.steps[0]?.does()).toContain('cannot set motd: motd: .motd: ');
            expect(did?.map((one) => one.does)).toStrictEqual(['set timezone to utc']);
            expect(failed?.message).toContain(way);
            expect([read(home, '.motd')[0], await kept()]).toStrictEqual([
                text,
                [
                    ['hi', true],
                    ['utc', true],
                ],
            ]);
        },
    );

    test.each(refusals)(
        'a setting that already holds its value plans nothing and is said (%s)',
        async (_kind, text, way) => {
            // Given - the same file, asking the value kept
            const { home, plan } = await fixture();
            overwrite(home, '.motd', text);
            const planned = await plan({ motd: 'hi', timezone: 'utc' });
            const [, failed] = (await planned.carry?.(context, root)) ?? [];

            // Then - nothing fails, and the sentence names the way out
            expect(planned.steps.map((step) => step.does())).toStrictEqual(['set timezone to utc']);
            expect([planned.notices?.length, failed]).toStrictEqual([1, undefined]);
            expect(planned.notices?.[0]).toContain(way);
        },
    );

    test.each(['edited', 'deleted'])(
        'taking a setting back stops managing a block its owner %s, in one reviewed step',
        async (kind) => {
            // Given - a setting the file left, whose block is its owner's now
            const { home, kept, plan } = await fixture();
            const text = kind === 'edited' ? `outside\n${block('his')}` : 'outside\n';
            overwrite(home, '.motd', text);
            const planned = await plan({}, 'motd');
            const [, failed] = (await planned.carry?.(context, root)) ?? [];

            // Then - the step says it, the file is as he has it, and the value is forgotten
            expect(planned.removes[0]?.steps[0]?.does()).toContain('and stop managing it');
            const [after] = await kept();
            expect([failed, read(home, '.motd')[0], after]).toStrictEqual([
                undefined,
                text,
                ['', false],
            ]);
        },
    );

    test('a setting whose file is a link is not taken back, and its value stays kept', async () => {
        // Given - the file replaced by a link
        const { home, kept, plan } = await fixture();
        overwrite(home, 'target', block('hi'));
        rmSync(join(home, '.motd'));
        symlinkSync(join(home, 'target'), join(home, '.motd'));
        const planned = await plan({}, 'motd');
        const [, failed] = (await planned.carry?.(context, root)) ?? [];

        // Then - it says the way out, and the target is untouched
        expect(failed?.message).toContain('moving the file aside');
        const [after] = await kept();
        expect([read(home, 'target')[0], after]).toStrictEqual([
            block('hi'),
            ['hi', true],
        ]);
    });

    test('a machine with no home fails its block alone; a wrong value still refuses the whole file', async () => {
        // Given - no home handed for the machine
        const store = new Store({ name: 'timezone', values: ['utc'] });
        const part = over(store, store, undefined, [motd]);
        const dev = newMachine('dev', part);
        const prepare = part.keys?.[0]?.prepare;
        const planned = await prepare?.(context, dev, '{"motd":"hi","timezone":"utc"}', []);
        const [did, failed] = (await planned?.carry?.(context, root)) ?? [];
        const wrong = await prepare?.(context, dev, '{"timezone":"nowhere"}', []).then(
            () => '',
            fails,
        );

        // Then - the block names the home, and nothing of the wrong file is planned
        expect(did?.map((one) => one.does)).toStrictEqual(['set timezone to utc']);
        expect(failed?.message).toContain('check that its user has a home folder');
        expect(wrong).toBe('settings.bad-value: timezone=nowhere');
    });
});
