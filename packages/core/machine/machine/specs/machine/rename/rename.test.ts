import { Program } from '../../../../../kernel/command/command.ts';
import {
    background,
    recordedOutput,
    recordedTarget,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import {
    hostKey,
    Technology,
} from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { image } from '../../../__tests__/machine/gateway.ts';
import { Host as Fake } from '../../../__tests__/machine/host.adapter.ts';
import { keep, made, owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { edit as editCall } from '../../../contract/machines.ts';
import { badName, running, taken, thisMacName } from '../../../contract/modes.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();
const encoder = new TextEncoder();

// value: a history some part keeps of each machine, keyed by its id, as the engine hands its store to the fleet.
const history = 'example.history';

// value: a machine the engine made and pinned, sharing a folder, with a history kept of it, beside another machine.
function renamable(): readonly [Technology, Process, Host] {
    const technology = new Technology({ name: image }, { name: 'dev' }, { name: 'lab' });
    const shelf = inProcess();
    shelf.plant(
        store.name,
        'dev',
        written({
            host_key: hostKey,
            id: 'dev',
            image,
            made: made.toISOString().replace('.000Z', 'Z'),
            mounts: ['code'],
            name: 'dev',
            system: 'linux',
        }),
    );
    keep(shelf, 'lab', 'linux');
    shelf.plant(history, 'dev', encoder.encode('{"documents":["follows dev.yaml"]}'));
    shelf.plant(history, 'lab', encoder.encode('{"documents":["follows lab.yaml"]}'));
    return [technology, shelf, owned(technology, shelf)];
}

async function rows(shelf: Process, kept: string): Promise<readonly string[]> {
    const listed = await shelf.list(context, kept);
    return listed.map((row) => row.key);
}

// value: the program over a host held in memory, and what it answers words with: its answer, or the code it refused.
function told(host: Fake): (...words: readonly string[]) => Promise<string> {
    const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
    return async (...words) => {
        const [, answered, refused] = await program.told(context, ['machines', ...words]);
        return refused === '' ? answered.trim() : refused.slice(0, refused.indexOf(':'));
    };
}

describe('rename', () => {
    test('show and logs prefer a current guest name to a matching id', nameFirst);

    test("a rename changes the machine's name alone: its id, its guest, its pin, its folders and its history stay", async () => {
        // Given - a pinned machine sharing a folder, with a history, beside another
        const [technology, shelf, host] = renamable();

        // When - it is renamed in the owner's words
        await host.rename(context, 'dev', 'Build Box');
        const [kept] = await host.book.get(context, 'dev');
        const fleet = await host.machines(context);

        // Then - the record under its id holds the new name; nothing else moved, and the hypervisor renamed nothing
        expect([
            technology.asked().some((asked) => asked.startsWith('rename')),
            await rows(shelf, store.name),
            await rows(shelf, history),
            [kept?.id, kept?.name, kept?.host_key, kept?.mounts],
            (await host.pinned(context, 'dev')) !== '',
            fleet.map((one) => [one.id, one.name]),
        ]).toStrictEqual([
            false,
            ['dev', 'lab'],
            ['dev', 'lab'],
            ['dev', 'Build Box', hostKey, ['code']],
            true,
            [
                ['dev', 'Build Box'],
                ['lab', 'lab'],
            ],
        ]);
    });

    test('the journal keeps both names of a rename, and nothing of a resize or a name refused', async () => {
        // Given - a stopped machine beside another
        const host = new Fake({ name: 'dev', state: 'stopped' }, { name: 'lab', state: 'stopped' });
        const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
        const noted = async (...words: readonly string[]): Promise<string> => {
            const line = recording(context, editCall.name);
            await program.told(line, ['machines', 'edit', 'dev', ...words]);
            return recordedOutput(line);
        };

        // When - it is resized, given a name held, renamed, then both at once
        const lines = [
            await noted('--cpus', '2'),
            await noted('--name', 'LAB'),
            await noted('--name', 'Build Box'),
            await noted('--name', 'dev', '--cpus', '3'),
        ];

        // Then - a line says the name the list no longer holds
        expect(lines).toStrictEqual([
            '',
            '',
            'rename of dev to Build Box',
            'resize and rename of Build Box to dev',
        ]);
    });

    test('the journal names the machine of a creation that failed', async () => {
        // Given - a host whose creation fails
        const host = new Fake({ name: 'dev', state: 'stopped' });
        host.create = async () => await Promise.reject(new Error('the host went away'));
        const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
        const line = recording(context, 'machines.create');

        // When - a machine is asked
        const [exit] = await program.told(line, ['machines', 'create', 'lab', '--image', 'base']);

        // Then - it failed, and its line names it
        expect([exit !== 0, recordedTarget(line)]).toStrictEqual([true, 'lab']);
    });

    test('a machine is made under the name typed, and gets the id derived from it, the next number when its slug is held', async () => {
        // Given - a host that holds a machine named test, whose id is lab
        const host = new Fake({ id: 'lab', name: 'test', state: 'stopped' });
        const machines = told(host);

        // When - six are made as typed: two share a held slug, two fold to the held id or name
        const answers = [
            await machines('create', 'Dev Linux', '--image', 'base'),
            await machines('create', 'Test!', '--image', 'base'),
            await machines('create', 'Test?', '--image', 'base'),
            await machines('create', 'Été 2026', '--image', 'base'),
            await machines('create', 'Test', '--image', 'base'),
            await machines('create', 'LAB', '--image', 'base'),
        ];

        // Then - each answers its id and its name, as typed; a name that folds to one held is taken
        expect(answers).toStrictEqual([
            '{"id":"dev-linux","name":"Dev Linux","state":"stopped"}',
            '{"id":"test-2","name":"Test!","state":"stopped"}',
            '{"id":"test-3","name":"Test?","state":"stopped"}',
            '{"id":"ete-2026","name":"Été 2026","state":"stopped"}',
            taken.code,
            taken.code,
        ]);
    });

    test('two creates at once of one name in two cases keep one machine', async () => {
        // Given - a host that holds no machine
        const host = new Fake();
        const machines = told(host);

        // When - Test and test are made at once
        const answers = await Promise.all([
            machines('create', 'Test', '--image', 'base'),
            machines('create', 'test', '--image', 'base'),
        ]);

        // Then - one is made, the other taken, and the fleet holds one machine
        const fleet = await host.machines();
        expect([answers.filter((one) => one === taken.code).length, fleet.length]).toStrictEqual([
            1, 1,
        ]);
    });

    test("the name This Mac's first run gave it is This Mac's, in any case: no machine is made or renamed under it", async () => {
        // Given - a Mac named Studio Mini by its first run, whose host holds dev
        const program = new Program({
            calls: over(new Fake({ id: 'dev', name: 'dev', state: 'stopped' }), [], {
                thisMac: async () => await Promise.resolve(['Studio Mini', true] as const),
            }).calls,
            name: 'spwn',
        });
        const asked = async (...words: readonly string[]): Promise<string> => {
            const answer = await program.told(context, ['machines', ...words]);
            return answer[2].slice(0, answer[2].indexOf(':'));
        };

        // When - a machine is made, and dev renamed, under that name
        const making = await asked('create', 'studio mini', '--image', 'base');
        const renamed = await asked('edit', 'dev', '--name', 'Studio Mini');

        // Then - both are refused as This Mac's
        expect([making, renamed]).toStrictEqual([thisMacName.code, thisMacName.code]);
    });

    test('a name is refused in one mode each: one held in any case, This Mac, one too long or with a control character', async () => {
        // Given - a host that holds a machine named Dev Linux
        const machines = told(new Fake({ id: 'dev-linux', name: 'Dev Linux', state: 'stopped' }));

        // When - machines are made under names that cannot be given
        const refused = [
            await machines('create', 'dev linux', '--image', 'base'),
            await machines('create', 'This Mac', '--image', 'base'),
            await machines('create', 'x'.repeat(65), '--image', 'base'),
            await machines('create', 'Dev\tLinux', '--image', 'base'),
            await machines('create', `Dev${String.fromCodePoint(0x20_2e)}Linux`, '--image', 'base'),
        ];

        // Then - each is refused in its own mode, and none was made
        expect([refused, await machines('list')]).toStrictEqual([
            [taken.code, thisMacName.code, badName.code, badName.code, badName.code],
            '{"machines":[{"id":"dev-linux","name":"Dev Linux","state":"stopped"}]}',
        ]);
    });

    test('a machine is reached by its id or by its name, each in any case, and both are answered', async () => {
        // Given - a machine whose name is not its id
        const machines = told(new Fake({ id: 'dev-linux', name: 'Dev Linux', state: 'stopped' }));

        // When - it is shown by its id and its name, each as written and in another case, then by a word of neither
        const shown = [
            await machines('show', 'dev-linux'),
            await machines('show', 'DEV-LINUX'),
            await machines('show', 'Dev Linux'),
            await machines('show', 'dev linux'),
            await machines('show', 'dev'),
        ];

        // Then - each spelling of the id or the name finds it; the other is no machine
        const found = '{"id":"dev-linux","name":"Dev Linux","state":"stopped","pages":[]}';
        expect(shown).toStrictEqual([found, found, found, found, 'machine.no-machine']);
    });

    test('testAnEditRenamesAStoppedMachine', async () => {
        // Given - a stopped machine of 50G beside one that runs
        const host = new Fake(
            { disk: 50, id: 'dev', name: 'Dev', state: 'stopped' },
            { id: 'lab', name: 'Lab Box', state: 'running' },
        );
        const edit = async (...words: readonly string[]): Promise<string> =>
            await told(host)('edit', ...words);

        // When - each refused rename and resize is asked, then each allowed one, the running one by its name
        const refused = [
            await edit('dev', '--name', 'This-Mac'),
            await edit('dev', '--name', 'LAB'),
            await edit('dev', '--name', 'lab box'),
            await edit('lab', '--disk', '60G'),
        ];
        const renamed = [
            await edit('dev', '--name', 'Build Box', '--disk', '60G'),
            await edit('LAB BOX', '--name', 'Lab Été'),
            await edit('lab', '--name', 'lab été'),
        ];
        const fleet = await host.machines();

        // Then - each refusal in its mode; the ids stay, the names change, dev is 60G
        expect([refused, renamed, fleet.map((one) => [one.id, one.name, one.disk])]).toStrictEqual([
            [thisMacName.code, taken.code, taken.code, running.code],
            [
                '{"id":"dev","name":"Build Box","state":"stopped","disk":60}',
                '{"id":"lab","name":"Lab Été","state":"running"}',
                '{"id":"lab","name":"lab été","state":"running"}',
            ],
            [
                ['dev', 'Build Box', 60],
                ['lab', 'lab été', undefined],
            ],
        ]);
    });
});

async function nameFirst(): Promise<void> {
    // Given - one machine is named Studio and another has studio as its id
    const machines = told(
        new Fake(
            { id: 'dev', name: 'Studio', state: 'stopped' },
            { id: 'studio', name: 'Lab', state: 'running' },
        ),
    );

    // Then - both the details and the logs belong to the machine named Studio
    expect([await machines('show', 'STUDIO'), await machines('logs', 'studio')]).toStrictEqual([
        '{"id":"dev","name":"Studio","state":"stopped","pages":[]}',
        '{"id":"dev","name":"Studio","lines":[]}',
    ]);
}
