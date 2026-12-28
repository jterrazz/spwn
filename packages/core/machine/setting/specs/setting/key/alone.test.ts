import { settled } from '@spwn/test/double';
import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { openFolder } from '../../../../../engine/system/contract/errors.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    doorOf,
    fails,
    key,
    motd,
    overwrite,
    read,
    seed,
} from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

const context = background();
const root = async () => await Promise.reject(new Error('no root'));
const block = (text: string): string =>
    `# >>> spwn setting motd >>>\n${text}\n# <<< spwn setting motd <<<\n`;

// value: each way the home of a machine refuses a block, what the file holds then, and words of its way out.
const refusals = [
    ['edited', `outside\n${block('his')}`, 'settings unset motd --on dev'],
    ['deleted', 'outside\n', 'settings unset motd --on dev'],
    [
        'damaged',
        '# >>> spwn setting motd >>>\n',
        'the line `# <<< spwn setting motd <<<` is missing after it',
    ],
    [
        'a NUL',
        'a\u0000b',
        String.raw`rm -f .motd.spwn-copy && cp -p .motd .motd.spwn-copy && chmod u+w .motd.spwn-copy && LC_ALL=C tr -d '\000' < .motd > .motd.spwn-copy && mv -f .motd.spwn-copy .motd`,
    ],
] as const;

// value: a door that says others may write in the folder of the keys as they are read.
async function loose() {
    return await Promise.reject(openFolder.of('dev: .ssh'));
}

async function fixture() {
    const home = seed({ '.motd': 'outside\n' });
    const store = new Store({ name: 'timezone', values: [] });
    const part = over(store, store, doorOf(home), [motd]);
    const dev = newMachine('dev', part);
    const settings = part.keys?.[0];
    const plan = async (wanted: object, ...gone: string[]): Promise<Prepared> => {
        const prepared = await settings?.prepare?.(context, dev, JSON.stringify(wanted), gone);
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
        expect(failed?.message).toContain(
            '`rm -f .motd.spwn-copy && cp -p .motd .motd.spwn-copy && mv -f .motd.spwn-copy .motd`',
        );
        const [after] = await kept();
        expect([read(home, 'target')[0], after]).toStrictEqual([block('hi'), ['hi', true]]);
    });

    test('a line left without its markers is said when its setting is taken back', async () => {
        // Given - the markers deleted by hand, and the line between them left
        const { home, kept, plan } = await fixture();
        overwrite(home, '.motd', 'outside\nhi\n');
        const planned = await plan({}, 'motd');
        const [, failed] = (await planned.carry?.(context, root)) ?? [];

        // Then - the step says the line still works before Spwn forgets it, and leaves it
        expect(planned.removes[0]?.steps[0]?.does()).toContain(
            'still there without its markers and still works: delete that line yourself',
        );
        const [after] = await kept();
        expect([failed, read(home, '.motd')[0], after]).toStrictEqual([
            undefined,
            'outside\nhi\n',
            ['', false],
        ]);
    });

    test('a folder others may write fails alone before anything runs', async () => {
        // Given - a door that refuses the folder as the file is read
        const store = new Store({ name: 'timezone', values: [] });
        const door = async () => ({ ...(await doorOf(seed({}))(context, dev)), read: loose });
        const part = over(store, store, door, [key]);
        const dev = newMachine('dev', part);
        const planned = await part.keys?.[0]?.prepare?.(
            context,
            dev,
            '{"key":"a","timezone":"utc"}',
            [],
        );
        const [did, failed] = (await planned?.carry?.(context, root)) ?? [];

        // Then - it says the folder and its command, and the other is set
        expect(did?.map((one) => one.does)).toStrictEqual(['set timezone to utc']);
        expect(failed?.message).toBe(
            'key: .ssh/authorized_keys: Spwn cannot manage the file as it is, and left it untouched (other accounts may write in the folder .ssh); on the machine, from the home folder, run `chmod go-w .ssh`, then ask again',
        );
    });

    test('a file its block would make too large fails alone in the plan, before a write is asked', async () => {
        // Given - a door that takes files of ten bytes, and a key longer than that
        const store = new Store({ name: 'timezone', values: [] });
        const door = async () => Object.assign(await doorOf(seed({}))(context, dev), { most: 10 });
        const part = over(store, store, door, [key]);
        const dev = newMachine('dev', part);
        const planned = await part.keys?.[0]?.prepare?.(context, dev, '{"key":"a"}', []);

        // Then - the plan says it cannot, and that every line of the file keeps working
        const does = planned?.steps.map((step) => step.does()) ?? [];
        expect(does).toHaveLength(1);
        expect(does[0]).toContain('.ssh/authorized_keys is too large for Spwn');
        expect(does[0]).toContain('every line in it keeps working as it is');
    });

    test('a machine with no home fails its block alone; a wrong value still refuses the whole file', async () => {
        // Given - no home handed for the machine
        const store = new Store({ name: 'timezone', values: ['utc'] });
        const part = over(store, store, undefined, [motd]);
        const dev = newMachine('dev', part);
        const prepare = part.keys?.[0]?.prepare;
        const planned = await prepare?.(context, dev, '{"motd":"hi","timezone":"utc"}', []);
        const [did, failed] = (await planned?.carry?.(context, root)) ?? [];
        const wrong = await prepare?.(context, dev, '{"timezone":"nowhere"}', [])
            .then(() => '')
            .catch(fails);

        // Then - the block names the home, and nothing of the wrong file is planned
        expect(did?.map((one) => one.does)).toStrictEqual(['set timezone to utc']);
        expect(failed?.message).toContain('check that its user has a home folder');
        expect(wrong).toBe('settings.bad-value: timezone=nowhere');
    });
});
