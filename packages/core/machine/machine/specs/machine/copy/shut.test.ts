import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { bytesOf, cleaned, copying, names } from '../../../__tests__/machine/copying.ts';
import { copying as foretold } from '../../../internal/application/copying.ts';

async function why(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
        return 'done';
    } catch (error) {
        return from(error).message;
    }
}

afterAll(cleaned);

// invariant: a path of a machine its user may not open is refused by that reason, whichever end it is and however the
// copy meets it, and nothing is copied: never a failure of what runs the machines, never a place where nothing is.
describe('shut', () => {
    test.each([
        ['a file it may not read', 'build:shut.txt', 'lab:b', 'build:shut.txt'],
        ['a file below a folder it may not enter', 'build:shut/a', 'lab:b', 'build:shut/a'],
        ['a folder that holds one it may not read', 'build:half', 'lab:b', 'build:half'],
        ['a place in a folder it may not enter', 'build:a', 'lab:shut/b', 'lab:shut/b'],
        ['a place below one', 'build:a', 'lab:shut/in/b', 'lab:shut/in/b'],
    ])('%s is refused as closed to the user of the machine', async (_what, source, to, at) => {
        // Given - two machines, each with a folder closed to its user, and files closed to it in build
        const c = await copying('real');
        const [build, lab] = ['build', 'lab'].map((name) => c.homes.get(name) ?? '');
        for (const home of [build ?? '', lab ?? '']) {
            mkdirSync(join(home, 'shut/in'), { recursive: true });
            mkdirSync(join(home, 'half'));
            for (const name of ['a', 'shut.txt', 'shut/a', 'half/a']) {
                writeFileSync(join(home, name), 'words');
            }
            for (const name of ['shut.txt', 'shut', 'half/a']) {
                chmodSync(join(home, name), 0);
            }
        }
        const input = { destination: to, overwrite: 'true', source };

        // When - it is copied, then only foretold
        const copied = await why(async () => await c.copier.copy(background(), input));
        const told = await why(async () => await foretold(c.copier, background(), input));
        for (const home of [build ?? '', lab ?? '']) {
            chmodSync(join(home, 'shut'), 0o700);
        }

        // Then - it names the path, and lab holds what it held
        expect(copied).toBe(`machine.closed-path: ${at}`);
        expect([`machine.closed-path: ${at}`, 'done']).toContain(told);
        expect(names(lab ?? '')).toStrictEqual(['a', 'half', 'shut', 'shut.txt']);
        expect(names(join(lab ?? '', 'shut'))).toStrictEqual(['a', 'in']);
        expect(bytesOf(join(build ?? '', 'a'))).toHaveLength(5);
    });

    test('a path where nothing is, in a folder it may enter, is still said to hold nothing', async () => {
        // Given - a machine with an empty home
        const c = await copying('real');

        // When - a file of a folder that is not there is copied out of it
        const input = { destination: 'lab:b', overwrite: 'false', source: 'build:none/a' };
        const said = await why(async () => await c.copier.copy(background(), input));

        // Then - nothing is there
        expect(said).toBe('machine.bad-path: build:none/a: nothing is there');
    });
});
