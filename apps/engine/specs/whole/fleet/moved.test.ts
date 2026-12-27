import { endedWithin, unmade } from '../__setup__/homes.ts';
import { digestOf, openedOver, started } from './__setup__/fleet.ts';
import { answer, asked, done, edited, followed, refusal, subject } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const files = {
    'machinefiles/dev.yaml':
        "kind: machinefile\nsummary: 'A machine with a tool.'\nplugins:\n    - '@fleet/tool'\n",
    'plugins/tool.yaml':
        "kind: plugin\nsummary: 'A tool apt installs.'\napp:\n    install:\n        apt: tool\n        brew: tool\n",
};
const on = ['--on', 'dev'];
const moved = [2, 'library.clone-moved', ''] as const;

describe('moved', () => {
    test('a clone that moved is said by the Library in every call that reads it, a validation names the clone, a removal needs none of it, and taking its commit lets them work', async () => {
        // Given - an Ubuntu that follows a file of a clone and holds its plugin, the clone at a commit not taken yet
        const { engine, place } = await openedOver('linux');
        await started(place);
        const clone = followed(place, files);
        asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
        const install = () =>
            asked(place, 'plugins', 'install', '@fleet/tool', ...on, '--confirm', '@fleet/tool');
        const held = install();
        edited(clone, 'tool', '# more\n');
        const reads = [
            ['plugins', 'show', '@fleet/tool', ...on],
            ['plugins', 'plan', '@fleet/tool', ...on],
            ['machinefile', 'explain', ...on],
            ['machinefile', 'plan', ...on],
            ['machinefile', 'diff', ...on],
            ['checks', 'run', ...on],
        ];
        const acts = [
            ['plugins', 'install', '@fleet/tool', ...on, '--confirm', '@fleet/tool'],
            ['plugins', 'update', '@fleet/tool', ...on, '--confirm', '@fleet/tool'],
            ['plugins', 'move', '@fleet/tool', '--to', 'brew', ...on, '--yes'],
            ['machinefile', 'apply', ...on, '--yes'],
            ['machinefile', 'update', ...on, '--yes'],
            ['machinefile', 'follow', '@fleet/dev', ...on],
            ['machines', 'create', 'next', '--from', '@fleet/dev'],
        ];

        // When - each call that reads the clone is asked, the plugin is removed, the commit is taken, and each is read again
        const refused = [...reads, ...acts].map((words) => refusal(asked(place, ...words)));
        const levels = asked(place, 'settings', 'levels', ...on);
        const needs = asked(place, 'overview', 'show', ...on).stdout;
        const validated = asked(place, 'machinefile', 'validate', '@fleet/dev', ...on);
        const removed = asked(
            place,
            'plugins',
            'remove',
            '@fleet/tool',
            ...on,
            '--confirm',
            '@fleet/tool',
        );
        const taken = asked(place, 'sources', 'update', 'fleet', '--yes');
        const read = reads.map((words) => refusal(asked(place, ...words)));
        const plan = asked(place, 'machinefile', 'plan', ...on);
        const applied = asked(
            place,
            'machinefile',
            'apply',
            ...on,
            '--seen',
            digestOf(plan.stdout),
            '--yes',
        );
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each said the clone moved, with the Library's repair, the settings were listed beside it, no row called the file badly written, and all work since
        expect([refusal(held), refused]).toStrictEqual([
            done,
            [...reads, ...acts].map(() => moved),
        ]);
        expect(needs).not.toContain('not a document of keys');
        expect([...refusal(validated), subject(validated)]).toStrictEqual([
            2,
            'machinefile.invalid',
            '',
            '@fleet/dev: the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit: fleet',
        ]);
        expect([removed, taken, applied].map((ran) => refusal(ran))).toStrictEqual([
            done,
            done,
            done,
        ]);
        const lacks = JSON.stringify(answer(levels)).includes('"unread":["library.clone-moved');
        expect([read, lacks, ended]).toStrictEqual([reads.map(() => done), true, 0]);
    }, 240_000);
});
