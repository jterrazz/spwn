import { createHash } from 'node:crypto';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import {
    applied,
    home,
    manifestOf,
    modeOf,
    owner,
    planned,
    plugin,
    removed,
    roots,
    run,
} from '../../../__tests__/plugin/files/home.ts';
import { marks } from '../../../internal/domain/filed.ts';

describe('whole', () => {
    afterEach(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a whole file lands over nothing or over the bytes Spwn placed, with its mode; a file of the owner's,
    // one he edited since, and a folder reached through a link are never written.
    test("a whole file is placed, replaced while it is Spwn's, and never over the owner's", async () => {
        // Given - a home, a file to place with a mode, and a file of the owner's where another would land
        const at = home();
        mkdirSync(join(at, '.config/his'), { recursive: true });
        writeFileSync(join(at, '.config/his/kept.toml'), 'his\n');
        mkdirSync(join(at, 'elsewhere'));
        symlinkSync(join(at, 'elsewhere'), join(at, '.config/linked'));
        const files = [
            { from: 'starship.toml', to: '~/.config/starship.toml' },
            { from: 'run', mode: '0755', to: '~/.config/tools/run' },
            { from: 'kept.toml', to: '~/.config/his/kept.toml' },
            { from: 'through', to: '~/.config/linked/through' },
        ];
        const one = manifestOf(files, ['a = 1\n', '#!/bin/sh\n', 'ours\n', 'x\n']);
        const two = manifestOf(files.slice(0, 1), ['a = 2\n']);

        // When - placed, placed again changed with a file dropped, edited by him, planned once more, then taken back
        const first = await applied(at, one);
        const modes = [modeOf(at, '.config/starship.toml'), modeOf(at, '.config/tools/run')];
        const second = await applied(at, two, { plugin, sum: `sha256:${'e'.repeat(64)}` });
        const replaced = readFileSync(join(at, '.config/starship.toml'), 'utf8');
        const dropped = existsSync(join(at, '.config/tools/run'));
        chmodSync(join(at, '.config/starship.toml'), 0o644);
        writeFileSync(join(at, '.config/starship.toml'), 'a = 3 # mine\n');
        const third = await applied(at, manifestOf(files.slice(0, 1), ['a = 4\n']), {
            plugin,
            sum: `sha256:${'f'.repeat(64)}`,
        });
        const taken = await removed(at);

        // Then - his files are his, the link was not followed, and the taking back leaves what he edited
        expect([
            first,
            modes,
            second,
            replaced,
            dropped,
            third,
            taken,
            readFileSync(join(at, '.config/starship.toml'), 'utf8'),
            readFileSync(join(at, '.config/his/kept.toml'), 'utf8'),
            readdirSync(join(at, 'elsewhere')),
            readdirSync(join(at, marks)),
        ]).toStrictEqual([
            {
                exits: [0, 0, 1],
                said: [
                    `${plugin}: ~/.config/his/kept.toml is the owner's, with no mark of Spwn's: its file is not placed`,
                ],
            },
            [0o644, 0o755],
            { exits: [0, 0], said: [] },
            'a = 2\n',
            false,
            {
                exits: [],
                said: [
                    `${plugin}: ~/.config/starship.toml was edited since Spwn placed it: it is the owner's now, and its file is not placed`,
                ],
            },
            [0],
            'a = 3 # mine\n',
            'his\n',
            [],
            [],
        ]);
    });

    // invariant: the step itself checks, when it runs, that the file it writes over is still the one Spwn placed, and
    // that nothing appeared where the plan saw nothing.
    test('a whole file that changed since the plan was read is not written over', async () => {
        // Given - a file Spwn placed and a plan that replaces it, then his edit; and a plan over nothing, then a file
        const [edited, appeared] = [home(), home()];
        const files = [{ from: 'f', to: '~/.config/f' }];
        await applied(edited, manifestOf(files, ['one\n']));
        const replacing = await planned(edited, manifestOf(files, ['two\n']));
        writeFileSync(join(edited, '.config/f'), 'his\n');
        const placing = await planned(appeared, manifestOf(files, ['one\n']));
        mkdirSync(join(appeared, '.config'));
        writeFileSync(join(appeared, '.config/f'), 'his\n');

        // When - both steps run
        const exits = [
            run(edited, replacing[0]?.step ?? []),
            run(appeared, placing[0]?.step ?? []),
        ];

        // Then - both are refused, and both files are his
        expect([
            exits.map((exit) => exit !== 0),
            readFileSync(join(edited, '.config/f'), 'utf8'),
            readFileSync(join(appeared, '.config/f'), 'utf8'),
        ]).toStrictEqual([[true, true], 'his\n', 'his\n']);
    });

    // invariant: a mark is believed only under the name its own words give, for the plugin asked: a file put among the
    // marks, or the mark of another plugin, takes nothing back.
    test("a forged mark and another plugin's mark take nothing back", async () => {
        // Given - a home where another plugin placed a file, and a forged mark that names a file of the owner's
        const at = home();
        const other = { plugin: '@fleet/other', sum: owner.sum };
        await applied(at, manifestOf([{ from: 'f', to: '~/.config/f' }], ['f\n']), other);
        writeFileSync(join(at, 'precious'), 'his\n');
        const holds = createHash('sha256').update('his\n').digest('hex');
        writeFileSync(join(at, marks, 'forged'), `${plugin} ${owner.sum} ${holds} file precious\n`);
        writeFileSync(join(at, marks, 'climbs'), `${plugin} ${owner.sum} ${holds} file ../x\n`);

        // When - the plugin is taken back
        const taken = await removed(at);

        // Then - no step, and both files are there
        expect([
            taken,
            readFileSync(join(at, 'precious'), 'utf8'),
            readFileSync(join(at, '.config/f'), 'utf8'),
        ]).toStrictEqual([[], 'his\n', 'f\n']);
    });
});
