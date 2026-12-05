import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { hostKey, Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { over } from '../../../composition.ts';
import { badName, running, taken, thisMacName } from '../../../contract/modes.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';
import { image } from '../__setup__/gateway.ts';
import { Host as Fake } from '../__setup__/host.adapter.ts';
import { keep, made, owned } from '../__setup__/owned.ts';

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

    test('a machine is made under the name typed, and gets the id derived from it, the next number when it clashes', async () => {
        // Given - a host that holds a machine whose id is test
        const host = new Fake({ id: 'test', name: 'Old Test', state: 'stopped' });
        const machines = told(host);

        // When - machines are made named as the owner types them, one clashing with the id held
        const answers = [
            await machines('create', 'Dev Linux', '--image', 'base'),
            await machines('create', 'Test', '--image', 'base'),
            await machines('create', 'Été 2026', '--image', 'base'),
        ];

        // Then - each answers its id and its name, as typed
        expect(answers).toStrictEqual([
            '{"id":"dev-linux","name":"Dev Linux","state":"stopped"}',
            '{"id":"test-2","name":"Test","state":"stopped"}',
            '{"id":"ete-2026","name":"Été 2026","state":"stopped"}',
        ]);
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
        ];

        // Then - each is refused in its own mode, and none was made
        expect([refused, await machines('list')]).toStrictEqual([
            [taken.code, thisMacName.code, badName.code, badName.code],
            '{"machines":[{"id":"dev-linux","name":"Dev Linux","state":"stopped"}]}',
        ]);
    });

    test('a machine is reached by its id or by its exact name, and both are answered', async () => {
        // Given - a machine whose name is not its id
        const machines = told(new Fake({ id: 'dev-linux', name: 'Dev Linux', state: 'stopped' }));

        // When - it is shown by its id, by its exact name, and by its name in another case
        const shown = [
            await machines('show', 'dev-linux'),
            await machines('show', 'Dev Linux'),
            await machines('show', 'dev linux'),
        ];

        // Then - the id and the exact name find it, any other spelling is no machine
        expect(shown).toStrictEqual([
            '{"id":"dev-linux","name":"Dev Linux","state":"stopped","pages":[]}',
            '{"id":"dev-linux","name":"Dev Linux","state":"stopped","pages":[]}',
            'machine.no-machine',
        ]);
    });

    test('testAnEditRenamesAStoppedMachine', async () => {
        // Given - a stopped machine of 50G beside one that runs
        const host = new Fake(
            { disk: 50, id: 'dev', name: 'Dev', state: 'stopped' },
            { id: 'lab', name: 'Lab', state: 'running' },
        );
        const edit = async (...words: readonly string[]): Promise<string> =>
            await told(host)('edit', ...words);

        // When - renamed to This Mac, onto a name held in another case, a running one resized; then renamed and resized
        // at once, the running one renamed, and one renamed to its own name in another case
        const refused = [
            await edit('dev', '--name', 'This Mac'),
            await edit('dev', '--name', 'LAB'),
            await edit('lab', '--disk', '60G'),
        ];
        const renamed = [
            await edit('dev', '--name', 'Build Box', '--disk', '60G'),
            await edit('Lab', '--name', 'Lab Été'),
            await edit('lab', '--name', 'lab été'),
        ];
        const fleet = await host.machines();

        // Then - each refusal in its mode; the ids stay, the names change, dev is 60G
        expect([refused, renamed, fleet.map((one) => [one.id, one.name, one.disk])]).toStrictEqual(
            [
                [thisMacName.code, taken.code, running.code],
                [
                    '{"id":"dev","name":"Build Box","state":"stopped","disk":60}',
                    '{"id":"lab","name":"Lab Été","state":"running"}',
                    '{"id":"lab","name":"lab été","state":"running"}',
                ],
                [
                    ['dev', 'Build Box', 60],
                    ['lab', 'lab été', undefined],
                ],
            ],
        );
    });
});
