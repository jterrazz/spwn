import { settled } from '@spwn/test/double';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { thisMac } from '../../../extension/machine.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { given } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Laid } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { asking, dev, lab } from './__setup__/asking.ts';
import { child, deletes, managing, marked, names, shelf } from './__setup__/managing.ts';
import { applied, gives, guards, kept, manages, scoped } from './__setup__/scoped.ts';

const yes = given(background());

// value: every act on one machine, beyond entering it, as a machine types it with its yes.
const acts: readonly (readonly [string, (name: string) => object])[] = [
    ['machines.start', (name) => ({ name })],
    ['machines.stop', (machine) => ({ machine })],
    ['machines.restart', (machine) => ({ machine })],
    ['machines.edit', (machine) => ({ cpus: '2', machine })],
    ['machines.edit', (machine) => ({ machine, name: 'other' })],
    ['machines.delete', (name) => ({ name, seen: '0123456789abcdef' })],
];

const other = (name: string, by?: string): Laid => ({
    ...(by === undefined ? {} : { by }),
    name,
    running: false,
    whole: true,
});

afterEach(settled);

describe('managed', () => {
    afterEach(released);

    test('a machine makes one, starts it, and deletes it by its mark once it is stopped', async () => {
        // Given - dev may manage, and no machine of its own is there
        const on = await managing([], { guests: { address: '192.168.64.2', boots: true } });
        const { calls } = asking(on);

        // When - it makes one, starts it, deletes it while it runs, then by the mark its plan answers once it is stopped
        const made = await calls('machines.create', { image: 'base', name: 'new' });
        const started = await calls('machines.start', { name: 'new' });
        const running = await deletes(on, 'new', dev, '0123456789abcdef');
        on.double.run({ argv: ['tart', 'stop', '--timeout', '0', 'new'] });
        const mark = await marked(on, 'new');
        const gone = await deletes(on, 'new', dev, mark);

        // Then - each is done, and nothing of it is left
        const maker = `"maker":{"creation":"${dev.creation}","id":"dev","name":"dev"}`;
        expect(made).toContain(maker);
        expect(started).toBe('{"id":"new","name":"new","state":"running"}');
        expect(running).toMatch(/^confirmation\.changed/u);
        expect([gone, await names(on)]).toStrictEqual(['{"id":"new","name":"new"}', ['dev']]);
    });

    test.each([
        ['itself', 'dev', 'engine.on-itself'],
        ['the machine that made it', 'mom', 'engine.not-its-own'],
        ['a machine of the owner', 'desk', 'engine.not-its-own'],
        ['a machine of the one it made', 'kid', 'engine.not-its-own'],
        ['a machine an earlier one of its name made', 'old', 'engine.not-its-own'],
        ['a machine it made that the owner protected', 'safe', 'engine.protected'],
        ['this computer', thisMac, 'engine.mac-only'],
        ['a machine that is not there', 'ghost', 'machine.no-machine'],
        ['a machine of a paired Mac', 'mini/lab', 'machine.no-machine'],
    ])('no act on %s is done, whatever the act', async (_what, target, code) => {
        // Given - dev, which mom made, and a machine of each kind
        const on = await scoped(manages, [
            { ...other('dev', 'mom@20261130T000000Z') },
            other('mom'),
            other('desk'),
            child,
            other('kid', lab.creation),
            other('old', 'dev@20250101T000000Z'),
            other('safe', dev.creation),
        ]);
        await applied(on);
        await gives(on, 'safe', guards);
        const before = [await names(on), await kept(on)];
        const ran = on.asked.length;

        // When - dev asks each act on it
        const { calls } = asking(on);
        const answers: string[] = [];
        for (const [name, input] of acts) {
            answers.push(await calls(name, input(target), yes));
        }

        // Then - each is refused for that reason and ends on what to do, and nothing was asked of a guest
        expect(answers.filter((one) => !one.startsWith(code))).toStrictEqual([]);
        expect(
            on.asked
                .slice(ran)
                .filter(([verb]) => ['delete', 'run', 'set', 'stop'].includes(verb ?? '')),
        ).toStrictEqual([]);
        expect([await names(on), await kept(on)]).toStrictEqual(before);
    });

    test.each([
        ['a file by its path', { from: 'machines/dev.yaml' }],
        ['a file by its whole path', { from: '/etc/hosts' }],
        ['a file above', { from: '../secret.yaml' }],
        ['a file of the home', { from: '~/dev.yaml' }],
        ['a folder of the Mac', { image: 'base', mount: 'work' }],
        ['the network of the Mac', { image: 'base', network: 'bridged' }],
        ['the preview a window read', { from: '@own/dev', preview: '5e1f' }],
        ['a press of a person', { from: '@own/dev', preview: '5e1f', press: 'one' }],
    ])('a machine makes none with %s', async (_what, input) => {
        // Given - dev may manage
        const on = await managing([], { besides: shelf });

        // When - it asks for one so, as it is and as a plan
        const answer = await asking(on).calls('machines.create', { ...input, name: 'new' });

        // Then - it is the owner's alone, and none is made
        expect(answer).toMatch(/^engine\.mac-only/u);
        await expect(names(on)).resolves.toStrictEqual(['dev']);
    });

    test('a file of the Library gives a size and an image alone: its scope, its protection and the rest wait for the owner', async () => {
        // Given - a file of the Library that gives a scope, protects and runs a step
        const on = await managing([], { besides: shelf });
        const before = await kept(on);

        // When - dev makes one from it
        const made = await asking(on).calls('machines.create', { from: '@own/dev', name: 'new' });

        // Then - the answer names what waits, and no scope, protection or step was given
        expect(made).toContain('"waits":["poem","protected","spwn"]');
        await expect(kept(on)).resolves.toStrictEqual(before);
        expect(on.asked).toContainEqual(['set', 'new', '--cpu', '2', '--memory', '4096']);
        expect(on.asked.filter((one) => one.includes('say'))).toStrictEqual([]);
    });

    test.each([
        ['cpus', '512', 'machine.over-mac: 512 processors asked, this Mac has 8'],
        ['memory', '64G', 'machine.over-mac: 64G of memory asked, this Mac has 16G'],
    ])(
        'a size this Mac does not have is refused to a machine, which reads the bound, and never to the owner: %s',
        async (key, size, says) => {
            // Given - a Mac of 8 processors and 16 gigabytes
            const has = new Map([
                ['hw.memsize', String(16 * 1024 ** 3)],
                ['hw.ncpu', '8'],
            ]);
            const on = await managing([], {
                guests: { says: (line) => has.get(line.split(' ').at(-1) ?? '') },
                mac: true,
            });
            const words = ['--image', 'base', `--${key}`, size];

            // When - dev and the owner ask for more
            const { calls } = asking(on);
            const asked = await calls('machines.create', {
                image: 'base',
                [key]: size,
                name: 'new',
            });
            const none = await names(on);
            const [exit] = await on.run('machines', 'create', 'new', ...words);

            // Then - dev is refused and made none, and the owner has his as before
            expect(asked).toContain(says);
            expect([none, exit]).toStrictEqual([['dev'], 0]);
            await expect(names(on)).resolves.toStrictEqual(['dev', 'new']);
        },
    );

    test('a delete goes by the mark of the very machine, never by a name, and the word of a person is refused', async () => {
        // Given - lab, which dev made, and its mark
        const on = await managing([child, other('two', dev.creation)]);
        const { calls } = asking(on);
        const mark = await marked(on, 'lab');

        // When - dev deletes with no mark, with no yes, with the mark of another and with one that is stale
        const answers = [
            await calls('machines.delete', { name: 'lab' }, yes),
            await calls('machines.delete', { name: 'lab', seen: mark }),
            await deletes(on, 'lab', dev, await marked(on, 'two')),
        ];
        await on.run('machines', 'edit', 'lab', '--name', 'photos');
        answers.push(await deletes(on, 'photos', dev, mark));

        // Then - each is refused as what it is, and both stay
        expect(answers.map((one) => one.split(':', 1)[0])).toStrictEqual([
            'confirmation.mark-needed',
            'confirmation.needed',
            'confirmation.changed',
            'confirmation.changed',
        ]);
        await expect(names(on)).resolves.toStrictEqual(['dev', 'lab', 'two']);
    });

    test('a disk nothing proves is deleted by no machine, and waits for the owner', async () => {
        // Given - the mark of the disk of lab is gone
        const on = await managing([child]);
        const mark = await marked(on, 'lab');
        rmSync(join(on.home, leaf, 'vms/vms/lab/.spwn-guest'));

        // When - dev reads its plan, then deletes it by the mark it had
        const answers = [await marked(on, 'lab'), await deletes(on, 'lab', dev, mark)];

        // Then - both send it to the owner, and lab stays
        expect(answers.filter((one) => !one.startsWith('machine.unproved'))).toStrictEqual([]);
        expect(answers[1]).toContain('ask the owner to look at it on the Mac');
        await expect(names(on)).resolves.toStrictEqual(['dev', 'lab']);
    });
});
