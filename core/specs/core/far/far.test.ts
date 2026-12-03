import { bench } from '../__setup__/bench.ts';

const local = 'link.local';

// value: the far calls of the machines, the images and the overview, each with an input that names no path of the Mac
// that answers.
const far: Readonly<Record<string, unknown>> = {
    'images.build': { machinefile: 'dev @studio/base' },
    'images.delete': { image: 'base' },
    'images.list': {},
    'images.show': { image: 'base' },
    'images.update': { image: 'base' },
    'machines.cp': { destination: 'lab:~/', source: 'dev:~/notes.txt' },
    'machines.delete': { name: 'dev' },
    'machines.list': {},
    'machines.logs': { lines: '10', machine: 'dev' },
    'machines.show': { name: 'dev' },
    'machines.start': { name: 'dev' },
    'overview.read': { machine: 'dev' },
};

// value: the calls the composed core answers to This Mac alone.
const hereAlone = [
    'machines.create',
    'machines.edit',
    'machines.restart',
    'machines.cleanup',
    'machines.stop',
    'machines.ssh',
    'machines.exec',
    'machines.unlock',
    'machines.wake',
    'machinefile.explain',
    'machinefile.validate',
    'plugins.list',
    'plugins.show',
    'plugins.install',
    'plugins.update',
    'plugins.remove',
    'plugins.move',
    'overview.brief',
    'setup.init',
];

describe('far', () => {
    test('testAPairedMacNeverCopiesAPathOfThisMac: a copy with an end on the Mac that answers is link.local, whichever end; one between two of its machines is served', async () => {
        // Given - the composed core, asked by a paired Mac
        const on = await bench();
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

        // When - each copy is asked
        const said = [];
        for (const input of ends) {
            said.push(await on.far('machines.cp', input));
        }
        const between = await on.far('machines.cp', far['machines.cp']);

        // Then - every end of this Mac refused at the door, the copy between machines served to its own refusal
        expect(said).toStrictEqual(ends.map(() => local));
        expect(between).not.toBe(local);
    });

    test('testAPairedMacNeverNamesAFileOfTheProjectOfThisMac: a Machinefile call or an image build naming a file of the project is link.local; a Library name is served', async () => {
        // Given - the composed core, and the calls that read a Machinefile
        const on = await bench();
        const names = [
            'machinefile.plan',
            'machinefile.apply',
            'machinefile.update',
            'machinefile.diff',
            'machinefile.follow',
        ];

        // When - each is asked by a paired Mac with a file of the project, then with none or a Library name
        const files = [];
        for (const name of names) {
            files.push(await on.far(name, { machine: 'dev', machinefile: 'machines/dev.yaml' }));
        }
        const paths = [];
        for (const machinefile of [
            'dev ../../.ssh/config',
            'dev file:///etc/passwd',
            'dev :/etc/passwd',
        ]) {
            paths.push(await on.far('images.build', { machinefile }));
        }
        const served = [
            await on.far('machinefile.plan', { machine: 'dev' }),
            await on.far('images.build', far['images.build']),
        ];

        // Then - every file of this Mac refused at the door, the others served
        expect([...files, ...paths]).toStrictEqual([...names, 1, 2, 3].map(() => local));
        expect(served.filter((one) => one === local)).toStrictEqual([]);
    });

    test('every far call of the machines, the images and the overview, asked by a paired Mac, reaches no root, no hypervisor and no folder of this Mac', async () => {
        // Given - the composed core over spied grounds
        const on = await bench();

        // When - each far call is asked by a paired Mac
        const said: Record<string, string> = {};
        for (const [name, input] of Object.entries(far)) {
            said[name] = await on.far(name, input);
        }

        // Then - each served, and neither the kernel root is made over, the system tart opens on, nor a folder was reached
        expect(Object.values(said).filter((one) => one === local)).toStrictEqual([]);
        expect(on.spied).toStrictEqual({ folders: [], kernel: [], system: [] });
    });

    test('every call the core answers to This Mac alone is link.local to a paired Mac, before it runs', async () => {
        // Given - the composed core
        const on = await bench();

        // When - each call answered here alone is asked by a paired Mac
        const said = [];
        for (const name of hereAlone) {
            said.push(await on.far(name, {}));
        }
        const marked = on.calls
            .filter((one) => !one.meta().far && hereAlone.includes(one.meta().name))
            .map((one) => one.meta().name);

        // Then - each refused at the door, and each is a call of the core marked here alone
        expect(said).toStrictEqual(hereAlone.map(() => local));
        expect(marked.toSorted()).toStrictEqual(hereAlone.toSorted());
    });
});
