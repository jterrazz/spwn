import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { cleaned, copying, names, text } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { copying as foretelling } from '../../../internal/application/copying.ts';

const context = background();

type Asked = readonly [source: string, destination: string, overwrite?: 'true'];

function input([source, destination, overwrite]: Asked) {
    return { destination, overwrite: overwrite ?? '', source };
}

async function foretold(c: Copying, ...asked: Asked) {
    return await foretelling(c.copier, context, input(asked));
}

async function refusal(act: Promise<unknown>): Promise<string> {
    try {
        await act;
        return 'none';
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
}

afterAll(cleaned);

describe('foretold', () => {
    test('a copy to a machine says what it carries, where it lands and what it replaces, and writes nothing', async () => {
        // Given - a machine whose own shell answers, with a folder Documents
        const c = await copying('real');
        const home = c.homes.get('build') ?? '';
        mkdirSync(join(home, 'Documents'));
        const to = 'build:~/Documents/';

        // When - a file is foretold, a folder too, then the file over one there
        const file = await foretold(c, 'report.pdf', to);
        const folder = await foretold(c, `${c.mac}/Projects/site`, to);
        const empty = names(join(home, 'Documents'));
        writeFileSync(join(home, 'Documents/report.pdf'), "the owner's own\n");
        const over = await foretold(c, 'report.pdf', to, 'true');
        const kept = text(join(home, 'Documents/report.pdf'));

        // Then - each names its landing, and the machine is as it was
        const at = 'build:~/Documents/report.pdf';
        expect(file).toStrictEqual({
            steps: [
                `Copy the file report.pdf, 11 bytes, to ${at}`,
                'Replace nothing: nothing has that name there',
            ],
            writes: [at],
        });
        expect(folder.steps[0]).toBe(
            `Copy the folder ${c.mac}/Projects/site, 3012 bytes, to build:~/Documents/site`,
        );
        expect(over.steps[1]).toBe('Replace whole the file there, which is not kept');
        expect([empty, kept]).toStrictEqual([[], "the owner's own\n"]);
    });

    test('a copy from a machine reads its size alone, and says the copy the act then makes', async () => {
        // Given - a machine that holds a folder of two files
        const c = await copying('real');
        const home = c.homes.get('build') ?? '';
        mkdirSync(join(home, 'site/assets'), { recursive: true });
        writeFileSync(join(home, 'site/index.html'), 'hello\n');
        writeFileSync(join(home, 'site/assets/a.txt'), 'four');

        // When - it is foretold, then made
        const plan = await foretold(c, 'build:site', `${c.mac}/Downloads`);
        const before = names(join(c.mac, 'Downloads'));
        const made = await c.copier.copy(context, input(['build:site', `${c.mac}/Downloads`]));

        // Then - nothing had come, and what came is what was said
        expect(plan).toStrictEqual({
            steps: [
                `Copy the folder build:site, 10 bytes, to ${c.mac}/Downloads/site`,
                'Replace nothing: nothing has that name there',
            ],
            writes: [`${c.mac}/Downloads/site`],
        });
        expect(before).toStrictEqual([]);
        expect([made.bytes, made.destination]).toStrictEqual([10, `${c.mac}/Downloads/site`]);
    });

    test('a copy is refused by its plan in the code of the copy', async () => {
        // Given - a machine with a report of its own and a folder that holds a link
        const c = await copying('real');
        const home = c.homes.get('build') ?? '';
        writeFileSync(join(home, 'report.pdf'), 'mine\n');
        mkdirSync(join(home, 'linked'));
        symlinkSync('/etc', join(home, 'linked/etc'));
        const asked: readonly Asked[] = [
            ['report.pdf', 'build:~/'],
            ['build:report.pdf', `${c.mac}/Documents`],
            ['build:linked', `${c.mac}/Downloads`],
            ['build:ghost', `${c.mac}/Downloads`],
            ['report.pdf', 'build:nowhere/report.pdf'],
            ['build:report.pdf', `${c.mac}/nowhere/report.pdf`],
            ['report.pdf', 'off:~/'],
            ['report.pdf', 'raw:~/'],
            ['report.pdf', `${c.mac}/Downloads`],
        ];

        // When - each is foretold, then asked
        const plans: string[] = [];
        const copies: string[] = [];
        for (const one of asked) {
            plans.push(await refusal(foretold(c, ...one)));
            const copied = c.copier.copy(context, input(one));
            copies.push(await refusal(copied));
        }

        // Then - both are refused alike, and none goes through
        expect(plans).toStrictEqual(copies);
        expect(plans).not.toContain('none');
    });
});
