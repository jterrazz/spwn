import { settled } from '@spwn/test/double';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { debian, library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';
import type { Far } from '../__setup__/paired.ts';

const local = 'link.answered: studio: link.local';

// value: the far calls of the machine bricks that change nothing or ask no word, each with an input that names no path
// of the Mac that answers, and what the composed core answers a paired Mac for it over machines that answer.
const served: Readonly<Record<string, readonly [input: unknown, answered: string]>> = {
    'images.list': [{}, '{"images":['],
    'images.show': [{ image: 'kit' }, 'link.answered: studio: image.no-image: kit'],
    'images.update': [{ image: 'kit' }, 'link.answered: studio: image.no-image: kit'],
    'machinefile.diff': [{ machine: 'dev' }, '{"machine":"dev","file":"Machinefile"'],
    'machinefile.list': [{ machine: 'dev' }, '{"machine":"dev"'],
    'machinefile.plan': [{ machine: 'dev' }, '{"machine":"dev","file":"Machinefile","steps":[{'],
    'machines.cp': [
        { destination: 'lab:~/', source: 'dev:~/notes.txt' },
        'link.answered: studio: machine.',
    ],
    'machines.list': [
        {},
        '{"machines":[{"id":"dev","name":"dev","state":"running","system":"linux"}',
    ],
    'machines.logs': [{ lines: '10', machine: 'dev' }, ''],
    'machines.show': [{ name: 'dev' }, '{"id":"dev","name":"dev"'],
    'overview.read': [{ machine: 'dev' }, '{"machine":"dev","needs":[],"lines":[]}'],
    'settings.set': [
        { machine: 'dev', name: 'editor', value: 'vim' },
        'link.answered: studio: settings.unknown-setting: editor',
    ],
    'settings.show': [
        { machine: 'dev', name: 'editor' },
        'link.answered: studio: settings.unknown-setting: editor',
    ],
};

// value: the far calls that change what a machine holds, each with the input of a paired Mac: none is answered over a
// link, which carries no word of the owner.
const confirming: Readonly<Record<string, unknown>> = {
    'images.delete': { image: 'kit' },
    'machinefile.apply': { machine: 'dev', seen: '0000000000000000' },
    'machinefile.unfollow': { machine: 'dev' },
    'machinefile.update': { machine: 'dev', seen: '0000000000000000' },
    'machines.delete': { name: 'dev' },
    'settings.unset': { machine: 'dev', name: 'editor' },
};

// value: the calls of the machine bricks the composed core answers to This Mac alone.
const hereAlone = [
    'machines.create',
    'machines.edit',
    'machines.rebuild',
    'machines.restart',
    'machines.cleanup',
    'machines.stop',
    'machines.ssh',
    'machines.exec',
    'machines.unlock',
    'machines.wake',
    'machinefile.covered',
    'machinefile.explain',
    'machinefile.preview',
    'machinefile.show',
    'machinefile.validate',
    'plugins.list',
    'plugins.show',
    'plugins.install',
    'plugins.update',
    'plugins.remove',
    'plugins.move',
    'plugins.import',
    'plugins.allow',
    'overview.brief',
    'setup.init',
];

// value: the families of the machine bricks that hold no far call, so a Mac that asks honestly sends none of theirs.
const silent = /^(?:plugins|setup)\./u;

// value: the calls of those families the composed core answers to This Mac alone.
const silenced = hereAlone.filter((name) => silent.test(name));

// value: the files of the Mac that answers a paired Mac may try to name, and the Library names it may; an absolute
// name, read from its own folder for This Mac's owner, stays outside the reach of a paired Mac.
const paths = [
    'Machinefile',
    '/etc/passwd',
    '/Users/owner/proj/Machinefile',
    'machines/dev.yaml',
    '../../.ssh/config',
    'file:///etc/passwd',
    ':/etc/passwd',
];
const names = ['kit', '@studio/base'];

// value: the calls of the Machinefile that read a file.
const reading = [
    'machinefile.plan',
    'machinefile.apply',
    'machinefile.update',
    'machinefile.diff',
    'machinefile.follow',
];

// value: the composed core over dev, running and following a Machinefile whose plan holds an admin step, and lab,
// stopped; a paired Mac that asks it over the link; and every command a guest ran as root.
async function paired(): Promise<{
    readonly far: Far;
    readonly on: Fleet;
    readonly rooted: readonly string[];
}> {
    const rooted: string[] = [];
    const on = await fleet(
        [
            { name: 'dev', running: true },
            { name: 'lab', running: false },
            { name: 'ubuntu', recorded: false, running: false, whole: true },
        ],
        { besides: library, guests: debian(rooted) },
    );
    writeFileSync(join(on.project, 'Machinefile'), 'plugins: [tool]\n');
    await on.run('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    const far = await pairedMac(on);
    on.spied.folders.splice(0);
    on.spied.kernel.splice(0);
    return { far, on, rooted };
}

// value: the runs of `tart` a proof saw, each by its verb alone.
function verbs(on: Fleet, from = 0): readonly string[] {
    return [...new Set(on.asked.slice(from).map((args) => args[0] ?? ''))].toSorted();
}

afterEach(settled);

describe('far', () => {
    afterEach(released);

    test('testAPairedMacNeverCopiesAPathOfThisMac: a copy with an end on the Mac that answers is link.local, whichever end; one between two of its machines is served', async () => {
        // Given - the composed core over machines that answer, asked by a paired Mac over the link
        const { far, on } = await paired();
        const ends = [
            {
                destination: '/proof/someone/Documents/report.pdf',
                overwrite: 'true',
                source: 'dev:~/notes.txt',
            },
            { destination: 'Documents/', overwrite: 'true', source: 'dev:~/notes.txt' },
            { destination: 'dev:~/', source: '/proof/someone/Documents/report.pdf' },
            { destination: 'lab:~/', source: 'report.pdf' },
            { destination: 'lab:~/', source: 'file:///etc/passwd' },
            { destination: 'lab:~/', source: ':/etc/passwd' },
        ];

        const before = on.asked.length;

        // When - each copy is asked
        const said = [];
        for (const input of ends) {
            said.push(await far('machines.cp', input));
        }
        const asked = on.asked.length;
        const between = await far('machines.cp', served['machines.cp']?.[0]);

        // Then - every end of this Mac refused before `tart` ran, the copy between machines served to its own refusal
        expect(said.map((one) => one.startsWith(local))).toStrictEqual(ends.map(() => true));
        expect([asked, on.asked.length > asked, between.startsWith(local)]).toStrictEqual([
            before,
            true,
            false,
        ]);
    });

    test('testAPairedMacNeverNamesAFileOfTheProjectOfThisMac: a Machinefile call or an image build naming a file of the project is link.local; a Library name is served', async () => {
        // Given - the composed core over machines that answer, and the calls that read a Machinefile
        const { far, on } = await paired();
        const before = on.asked.length;

        // When - each is asked by a paired Mac with each path of this Mac, then an image build with each
        const files = [];
        for (const name of reading) {
            for (const machinefile of [...paths, ...names]) {
                files.push(await far(name, { machine: 'dev', machinefile }));
            }
        }
        const builds = [];
        for (const path of [...paths, 'project:%2Ftmp/machines/dev.yaml']) {
            builds.push(
                await far('images.build', { machinefile: `kit ${path}` }),
                await far('images.build', { machinefile: path }),
            );
        }
        const asked = on.asked.length - before;
        const named: string[] = [];
        for (const name of names) {
            named.push(await far('images.build', { machinefile: name }));
        }

        // Then - every file refused at the door before `tart` ran, whatever word names it; a Library name reaches the build
        expect(
            [files, builds].map((all) => all.filter((one) => !one.startsWith(local))),
        ).toStrictEqual([[], []]);
        expect([asked, named.map((one) => one.startsWith(local))]).toStrictEqual([
            0,
            [false, false],
        ]);
        expect(named.map((one) => one.includes('the image phase of'))).toStrictEqual([true, true]);
    });

    test('a far follow that names no file is link.local at the door, as a follow always reads the project of the Mac that answers, and nothing reaches a machine', async () => {
        // Given - the composed core over machines that answer, asked by a paired Mac
        const { far, on } = await paired();
        const before = on.asked.length;

        // When - a follow of dev is asked with no file, and with an empty one
        const said = [
            await far('machinefile.follow', { machine: 'dev' }),
            await far('machinefile.follow', { machine: 'dev', machinefile: '' }),
        ];

        // Then - both refused at the door before `tart` ran
        expect([said.map((one) => one.startsWith(local)), on.asked.length]).toStrictEqual([
            [true, true],
            before,
        ]);
    });

    test('every far call that asks no word, asked by a paired Mac over machines that answer, is served by its brick and reaches no root, no folder and no program of this Mac but the engine own tart', async () => {
        // Given - the composed core over dev and lab, asked by a paired Mac
        const { far, on, rooted } = await paired();

        // When - each far call is asked
        const said: Record<string, string> = {};
        for (const [name, [input]] of Object.entries(served)) {
            said[name] = await far(name, input);
        }

        // Then - each answered by its brick, nothing run as root in a guest, the kernel root is made over never asked a program
        expect(
            Object.entries(served)
                .filter(([name, [, answered]]) => said[name]?.startsWith(answered) !== true)
                .map(([name]) => `${name}: ${said[name] ?? ''}`),
        ).toStrictEqual([]);
        expect([rooted, on.spied.kernel, on.unanswered, verbs(on)]).toStrictEqual([
            [],
            [],
            [],
            ['exec', 'list'],
        ]);
    });

    test('every far call that changes what a machine holds asks the owner a word no link carries: a paired Mac is answered confirmation, and nothing ran', async () => {
        // Given - the composed core over dev and lab, asked by a paired Mac
        const { far, on, rooted } = await paired();
        const marked = on.calls
            .map((one) => one.meta())
            .filter((meta) => meta.far && meta.confirms)
            .map((meta) => meta.name);
        const before = on.asked.length;

        // When - each far call that confirms is asked
        const said: string[] = [];
        for (const name of Object.keys(confirming)) {
            said.push(await far(name, confirming[name]));
        }

        // Then - these are every far call that confirms, each refused for the word, and `tart` only listed its guests
        expect(marked.toSorted()).toStrictEqual(Object.keys(confirming));
        expect(
            said.map((one) => one.startsWith('link.answered: studio: confirmation.')),
        ).toStrictEqual(said.map(() => true));
        expect([rooted, verbs(on, before).filter((verb) => verb !== 'list')]).toStrictEqual([
            [],
            [],
        ]);
    });

    test('every call the core answers to This Mac alone is link.local to a paired Mac, before it runs', async () => {
        // Given - the composed core over machines that answer
        const { far, on, rooted } = await paired();
        const here = on.calls
            .map((one) => one.meta())
            .filter((meta) => !meta.far)
            .map((meta) => meta.name);
        const before = on.asked.length;

        // When - each call not marked far is asked by a paired Mac
        const said: string[] = [];
        for (const name of here) {
            said.push(await far(name, {}));
        }

        const refused = new Map(here.map((name, at) => [name, said[at] ?? '']));

        // Then - each refused by the Mac that answers, or never sent by a Mac that asks honestly, its family holding no far call; the calls of the machine bricks answered here alone among them, nothing run
        expect(
            said.filter((one) => !one.startsWith(local) && !one.startsWith('link.off: studio:')),
        ).toStrictEqual([]);
        expect(hereAlone.filter((name) => !here.includes(name))).toStrictEqual([]);
        expect(
            hereAlone.filter(
                (name) => !silent.test(name) && refused.get(name)?.startsWith(local) !== true,
            ),
        ).toStrictEqual([]);
        expect([rooted, on.asked.length - before, on.spied]).toStrictEqual([
            [],
            0,
            { folders: [], kernel: [] },
        ]);
    });

    test('a call of the plugins or of setup a paired Mac sends anyway, its channel put on at both ends, is refused link.local by the Mac that answers, before it runs', async () => {
        // Given - the composed core, and a paired Mac whose link and the core's put the channels of those families on
        const rooted: string[] = [];
        const on = await fleet([{ name: 'dev', running: true }], {
            besides: library,
            guests: debian(rooted),
        });
        const sends = await pairedMac(on, undefined, silent);
        on.spied.folders.splice(0);
        on.spied.kernel.splice(0);
        const before = on.asked.length;

        // When - it asks each of their calls
        const said: string[] = [];
        for (const name of silenced) {
            said.push(await sends(name, {}));
        }

        // Then - each refused by the Mac that answers as answered at This Mac alone, nothing run, nothing reached
        expect(silenced).toStrictEqual([
            'plugins.list',
            'plugins.show',
            'plugins.install',
            'plugins.update',
            'plugins.remove',
            'plugins.move',
            'plugins.import',
            'plugins.allow',
            'setup.init',
        ]);
        expect(said.map((one) => one.startsWith(`${local}: `))).toStrictEqual(
            silenced.map(() => true),
        );
        expect([rooted, on.asked.length - before, on.spied]).toStrictEqual([
            [],
            0,
            { folders: [], kernel: [] },
        ]);
    });
});
