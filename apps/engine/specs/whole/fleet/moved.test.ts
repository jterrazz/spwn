import { chmodSync } from 'node:fs';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { digestOf, openedOver, started } from './__setup__/fleet.ts';
import { answer, asked, done, followed, refusal, subject } from './__setup__/repairs.ts';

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
const foreign = [2, 'library.folder-foreign', ''] as const;

describe('moved', () => {
    test('a folder others can write in is said by the Library in every call that reads it, a validation names it, a removal needs none of it, and taking the right back lets them work', async () => {
        // Given - an Ubuntu that follows a file of an open folder and holds its plugin, the folder then written by its group too
        const { engine, place } = await openedOver('linux');
        await started(place);
        const folder = followed(place, files);
        asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
        const install = () =>
            asked(place, 'plugins', 'install', '@fleet/tool', ...on, '--confirm', '@fleet/tool');
        const held = install();
        chmodSync(folder, 0o775);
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

        // When - each call that reads the folder is asked, the plugin is removed, the right is taken back, and each is read again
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
        chmodSync(folder, 0o755);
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

        // Then - each said the folder is not the owner's alone, with the Library's repair, the settings were listed beside it, no row called the file badly written, and all work since
        expect([refusal(held), refused]).toStrictEqual([
            done,
            [...reads, ...acts].map(() => foreign),
        ]);
        expect(needs).not.toContain('not a document of keys');
        expect([...refusal(validated), subject(validated)]).toStrictEqual([
            2,
            'machinefile.invalid',
            '',
            '@fleet/dev: a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link: fleet',
        ]);
        expect([removed, applied].map((ran) => refusal(ran))).toStrictEqual([done, done]);
        const lacks = JSON.stringify(answer(levels)).includes('"unread":["library.folder-foreign');
        expect([read, lacks, ended]).toStrictEqual([reads.map(() => done), true, 0]);
    }, 240_000);
});
