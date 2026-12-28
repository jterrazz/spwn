import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    bytesOf,
    cleaned,
    copying,
    names,
    spread,
    text,
} from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';

const context = background();

async function copied(c: Copying, source: string, destination: string, overwrite = false) {
    return await c.copier.copy(context, {
        destination,
        overwrite: overwrite ? 'true' : '',
        source,
    });
}

afterAll(cleaned);

describe('scripts', () => {
    test('each path a copy hands a machine is a parameter of a fixed script, never a word of it nor an option', async () => {
        // Given - a file of the home whose name starts with a dash, and a machine
        const c = await copying();
        const build = c.homes.get('build') ?? '';
        writeFileSync(join(c.mac, 'Documents', '-zz'), 'dash\n');

        // When - it goes to the machine under a folder whose name starts with a dash, then comes back
        mkdirSync(join(build, '-oo'));
        await copied(c, `${c.mac}/Documents/-zz`, 'build:-oo');
        await copied(c, 'build:-oo/-zz', `${c.mac}/Downloads`);

        const scripts = c.shells
            .flatMap((shell) => shell.asked)
            .filter((words) => words[0] === 'sh');
        const fixed = scripts.every((words) => {
            const script = words[2] ?? '';
            return (
                words[1] === '-c' &&
                words[3] === 'sh' &&
                !script.includes('-zz') &&
                !script.includes('-oo')
            );
        });
        const landed = [text(join(build, '-oo/-zz')), text(join(c.mac, 'Downloads/-zz'))];

        // Then - each script is `sh -c <script> sh <parameters>`, no name a word of it, the file under its own name
        expect([scripts.length > 0, fixed, landed]).toStrictEqual([
            true,
            true,
            ['dash\n', 'dash\n'],
        ]);
    });

    test('the scripts, run by a real shell, read each path of a machine from its home, a dash-led one never as an option', async () => {
        // Given - machines answered by the system's own sh away from their home, a file and a folder named with a dash
        const c = await copying('real');
        const build = c.homes.get('build') ?? '';
        writeFileSync(join(c.mac, 'Documents', '-zz'), 'dash\n');
        mkdirSync(join(build, '-oo'));

        // When - the file and a folder go there and come back, each replaced in the machine by a newer one first
        await copied(c, `${c.mac}/Documents/-zz`, 'build:-oo');
        await copied(c, 'build:-oo/-zz', `${c.mac}/Downloads`);
        await copied(c, `${c.mac}/Projects/site`, 'build:-oo');
        writeFileSync(join(c.mac, 'Documents', '-zz'), 'newer\n');
        writeFileSync(join(c.mac, 'Projects/site/index.html'), '<p>newer</p>\n');
        await copied(c, `${c.mac}/Documents/-zz`, 'build:-oo', true);
        await copied(c, `${c.mac}/Projects/site`, 'build:-oo', true);
        await copied(c, 'build:-oo', `${c.mac}/Projects`);

        // Then - each landed under its own name, read from the machine's home, and nothing was left beside them
        expect([
            text(join(c.mac, 'Downloads/-zz')),
            names(join(build, '-oo')),
            text(join(c.mac, 'Projects/-oo/-zz')),
            text(join(c.mac, 'Projects/-oo/site/index.html')),
            bytesOf(join(c.mac, 'Projects/-oo/site/assets/logo.bin')),
        ]).toStrictEqual(['dash\n', ['-zz', 'site'], 'newer\n', '<p>newer</p>\n', spread(3000)]);
    });
});
