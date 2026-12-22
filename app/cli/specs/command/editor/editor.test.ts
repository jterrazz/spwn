import { noEditor } from '@spwn/core/engine/engine/contract/preferences';
import { realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readFileSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { editorsOf } from '../../../infrastructure/outbound/desktop/editors.ts';
import { homeOf, left, seatIn } from '../__setup__/device.ts';
import { cleared, opened } from '../__setup__/files.ts';

afterEach(async () => {
    await left();
    cleared();
});

const place = '.config/spwn-next/preferences.yaml';

const kernel = realKernel((code) => {
    throw new Error(`the process was asked to end with ${String(code)}`);
});

// value: a program of a name in a folder of a home, which writes its own path and its words into the file it is handed
// last.
function put(home: string, name: string, mode = 0o755): string {
    const path = join(home, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `#!/bin/sh\nfor last; do :; done\necho "# $0 $*" >> "$last"\n`);
    chmodSync(path, mode);
    return path;
}

// value: a home whose preferences name an editor.
function naming(editor: string): string {
    const home = homeOf();
    mkdirSync(dirname(join(home, place)), { recursive: true });
    writeFileSync(join(home, place), `editor: ${editor}\n`);
    return home;
}

// value: what opens for a home whose terminal searches the folders given, or the words of the refusal; the home is `~`.
async function opens(home: string, ...folders: readonly string[]): Promise<unknown> {
    return await opensAs(kernel.self.uid, home, ...folders);
}

// value: the same, for a user who may be another than the one whose files they are.
async function opensAs(
    uid: number,
    home: string,
    ...folders: readonly string[]
): Promise<unknown> {
    const state = join(home, '.local', 'state', 'spwn-next');
    const files = async () => await opened(home);
    const path = folders.map((one) => (one.startsWith('.') ? one : join(home, one))).join(':');
    const at = { files, home, kernel, path, state, uid };
    try {
        const told = JSON.stringify(await editorsOf(at)(background())).replaceAll(home, '~');
        return JSON.parse(told);
    } catch (error) {
        return error instanceof Error ? error.message.replaceAll(home, '~') : '';
    }
}

// invariant: a name in the preferences is looked for once on the PATH; the path found is said, kept and run from then
// on, and no other program of that name ever takes its place in silence.
describe('editor', () => {
    test('a name is looked for once, its path said and kept with its words, whatever comes before it later', async () => {
        // Given - preferences that name an editor by its name, and a program of it in a folder whose name holds a space
        const home = naming('code --wait');
        put(home, 'my bin/code');

        // When - it opens, then again once another program of the name comes first
        const first = await opens(home, 'none', 'my bin');
        put(home, 'other/code');
        const second = await opens(home, 'other', 'my bin');

        // Then - the first says the path, and both run it with its words
        const editor = ['~/my bin/code', '--wait'];
        expect([first, second]).toStrictEqual([{ editor, found: '~/my bin/code' }, { editor }]);
        expect(readFileSync(join(home, place), 'utf8')).toBe('editor: code --wait\n');
    });

    test('a name found nowhere is refused with that word and the file that holds it', async () => {
        // Given - a folder that holds the name as a folder, one as a file nobody runs, and one named from no root
        const home = naming('code --wait');
        mkdirSync(join(home, 'one', 'code'), { recursive: true });
        put(home, 'two/code', 0o644);

        // When - it opens
        const told = await opens(home, 'one', 'two', '.', './two');

        // Then - none is it, and nothing is kept
        expect(told).toBe(
            `${noEditor.code}: code is in none of the folders this terminal searches`,
        );
        expect(existsSync(join(home, '.local/state/spwn-next/editor'))).toBe(false);
    });

    test('a name in a folder named from no root is not run, though the program is there', async () => {
        // Given - a program of the name in a folder this terminal searches by a path from where it stands
        const home = naming('code');
        put(home, 'bin/code');

        // When - it opens
        const told = await opens(home, relative('.', join(home, 'bin')));

        // Then - it is refused as a name found nowhere
        expect(told).toBe(
            `${noEditor.code}: code is in none of the folders this terminal searches`,
        );
    });

    test('preferences linked from their place name the editor, and those of another user name none', async () => {
        // Given - preferences kept in another folder of the home, with a link at their place
        const home = naming('/bin/ls -n');
        renameSync(join(home, place), join(home, 'kept.yaml'));
        symlinkSync(join(home, 'kept.yaml'), join(home, place));

        // When - it opens for their owner, then for another user
        const told = [await opens(home), await opensAs(kernel.self.uid + 1, home)];

        // Then - the owner's word is read through the link, and no one else's
        expect(told).toStrictEqual([
            { editor: '/bin/ls -n' },
            { editor: '/usr/bin/nano', unset: `~/${place}` },
        ]);
    });

    test('a kept path that is gone is said and the next editor opens, then the name is looked for again and said', async () => {
        // Given - a name whose path is kept, then taken away, another program of the name being there
        const home = naming('code');
        const kept = put(home, 'bin/code');
        await opens(home, 'bin');
        rmSync(kept);
        put(home, 'other/code');

        // When - it opens twice
        const told = [await opens(home, 'bin', 'other'), await opens(home, 'bin', 'other')];

        // Then - the other never opens in silence
        expect(told).toStrictEqual([
            { editor: '/usr/bin/nano', gone: '~/bin/code' },
            { editor: ['~/other/code'], found: '~/other/code' },
        ]);
    });

    test('a path from the root is taken as it is written, and said when nothing is there', async () => {
        // Given - preferences that name a program by its path, and one where nothing is
        const [home, bare] = [naming('/bin/ls -n'), naming('/nowhere/code')];

        // When - each opens
        const told = [await opens(home), await opens(bare)];

        // Then - the first is run as it is, and the second gives way
        expect(told).toStrictEqual([
            { editor: '/bin/ls -n' },
            { editor: '/usr/bin/nano', gone: '/nowhere/code' },
        ]);
    });

    test.each(['nowhere-at-all', 'bin/code', '/bin/sh -c "id"'])(
        'at a terminal, `%s` is refused as a mistake, with what to write',
        async (editor) => {
            // Given - preferences that name an editor Spwn cannot run
            const seat = seatIn(naming(`'${editor}'`));

            // When - the preferences are edited
            const { exit } = await seat.typed('preferences edit', '');

            // Then - the refusal names it as the person's own, never as a failure to report
            const shown = seat.shown().replaceAll(/\s+/gu, ' ');
            expect(exit).toBe(2);
            expect(shown).toContain(noEditor.when);
            expect(shown).toContain(noEditor.repair);
            expect(shown).not.toContain('report it');
        },
    );

    test('at a terminal, the shipped command line says the path found once and opens it on the preferences', async () => {
        // Given - a home whose preferences name an editor of the PATH, at its terminal
        const home = naming('code --wait');
        const code = put(home, 'bin/code');
        const seat = seatIn(home);
        seat.struck(`export PATH='${join(home, 'bin')}':"$PATH"\n`);

        // When - the preferences are edited twice
        const exits = [];
        const said = [];
        for (const _ of [1, 2]) {
            seat.shown();
            const { exit } = await seat.typed('preferences edit', '');
            exits.push(exit);
            said.push(seat.shown().includes(`Editor: ${code}`));
        }

        // Then - it is said the first time alone, and opened on the file each time
        const line = `# ${code} --wait ${join(home, place)}\n`;
        expect([exits, said]).toStrictEqual([
            [0, 0],
            [true, false],
        ]);
        expect(readFileSync(join(home, place), 'utf8')).toBe(`editor: code --wait\n${line}${line}`);
    });
});
