import { judgeOf, realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { inProcess } from '@spwn/core/kernel/record/process';
import { mkdirSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { program } from '../program.ts';
import type { Beside } from '../program.ts';
import { cleared, short } from './support/ground.ts';
import { asked, laidOut, lay } from './support/laid.ts';

afterEach(cleared);

const context = background();
const encoder = new TextEncoder();

// value: the judge of the real kernel, whose process no proof here ends.
const judge = judgeOf(
    realKernel((code) => {
        throw new Error(`the proof asked to end with ${String(code)}`);
    }),
);

type Carried = {
    readonly above: string;
    readonly beside: Beside;
    readonly real: string;
};

// value: the program over a folder `code/fleet` whose record came from v0.2.0 by a path below a link, `short/fleet`.
async function carried(): Promise<Carried> {
    const { grounds } = await laidOut();
    const above = realpathSync(short());
    lay(join(above, 'code/fleet/plugins/lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
    symlinkSync(join(above, 'code'), join(above, 'short'));
    const shelf = inProcess();
    const given = join(above, 'short/fleet');
    await shelf.put(
        context,
        'sources.followed',
        'fleet',
        encoder.encode(JSON.stringify({ kind: 'source', name: 'fleet', given })),
    );
    const beside = program({ ...grounds, judged: judge }).beside({ shelf });
    return { above, beside, real: join(above, 'code/fleet') };
}

async function pathOf(beside: Beside): Promise<string | undefined> {
    const { said } = await asked(beside, 'sources.list', {});
    return /"path":"(?<path>[^"]+)"/u.exec(said)?.groups?.path;
}

// value: what a refusal says, then its repair.
function told(error: unknown): string {
    const failure = held(error);
    return `${String(failure?.message)}\n${String(failure?.repair)}`;
}

describe('followed', () => {
    // invariant: the path v0.2.0 was given has its links followed once, at its first read, and its real path takes its
    // place: a link changed afterwards leads nowhere, since the record passes none any more.
    test('a folder v0.2.0 recorded below a link is read, and recorded by its real path', async () => {
        // Given - the record of v0.2.0, whose path passes a link, and another folder that link may lead to
        const { above, beside, real } = await carried();
        lay(join(above, 'other/fleet/plugins/lint.yaml'), "kind: plugin\nsummary: 'Other.'\n");

        // When - it is read, then again once the link leads to the other folder
        const [, found] = await beside.plugin(context, '@fleet/lint');
        const path = await pathOf(beside);
        rmSync(join(above, 'short'));
        symlinkSync(join(above, 'other'), join(above, 'short'));
        const shown = await asked(beside, 'library.show', { name: '@fleet/lint' });

        // Then - the real path is what is recorded, and the first folder is what is read
        expect([found, path]).toStrictEqual([true, real]);
        expect([
            shown.refused,
            shown.said.includes('Lint.'),
            shown.said.includes('Other.'),
        ]).toStrictEqual([false, true, false]);
    });

    // invariant: once recorded, a path that leads elsewhere is refused, and the three ways out it names all work.
    test('a recorded path replaced by a link is refused, and opens again where the folder is now', async () => {
        // Given - the record settled on its real path, then the folder moved and a link laid in its place
        const { above, beside, real } = await carried();
        await beside.plugin(context, '@fleet/lint');
        renameSync(join(above, 'code'), join(above, 'moved'));
        symlinkSync(join(above, 'moved'), join(above, 'code'));

        // When - it is read, then opened where it is now under its name, and read again
        const refused = await beside.plugin(context, '@fleet/lint').catch(told);
        const now = join(above, 'moved/fleet');
        const reopened = await asked(beside, 'sources.open', { name: 'fleet', path: now });
        const shown = await asked(beside, 'library.show', { name: '@fleet/lint' });

        // Then - the refusal says where the path leads, and the advice it gives works
        expect(refused).toContain(`${real} now leads to ${now}`);
        expect(refused).toContain('spwn sources open <path> --name <name>');
        expect(refused).not.toContain('chmod');
        expect([reopened.refused, shown.refused]).toStrictEqual([false, false]);
    });

    test('a folder v0.2.0 recorded that is gone stays listed, and is recorded by its real path when it is back', async () => {
        // Given - the record of v0.2.0, whose folder is away
        const { above, beside, real } = await carried();
        renameSync(real, join(above, 'away'));

        // When - the sources are listed, then again once the folder is back
        const gone = await pathOf(beside);
        renameSync(join(above, 'away'), real);
        const back = await pathOf(beside);

        // Then - the path is kept as it was given, then is the real one
        expect([gone, back]).toStrictEqual([join(above, 'short/fleet'), real]);
    });

    // invariant: nothing holds an opened folder between two reads, so the disk it is on can be ejected, and a folder put
    // back at its path is read at once.
    test('an opened folder is held by no descriptor between two reads', async () => {
        // Given - a program that has read its own folder, and the descriptors its process holds
        const { above, beside, real } = await carried();
        await asked(beside, 'library.list', {});
        const before = readdirSync('/dev/fd').length;

        // When - six other folders are opened and read, then the first is made again with another plugin
        for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) {
            const path = join(above, name);
            mkdirSync(join(path, 'plugins'), { recursive: true });
            await asked(beside, 'sources.open', { path });
        }
        await asked(beside, 'library.list', {});
        const after = readdirSync('/dev/fd').length;
        rmSync(real, { recursive: true });
        lay(join(real, 'plugins/back.yaml'), "kind: plugin\nsummary: 'Back.'\n");
        const [, found] = await beside.plugin(context, '@fleet/back');

        // Then - no descriptor is left, and what stands at the path now is what is read
        expect(after).toBe(before);
        expect(found).toBe(true);
    });

    // invariant: what a plugin does not take refuses nothing, and a folder of a kind that is a link is the cause said
    // when a name is not found.
    test('a file too large beside a plugin refuses only when it is taken, and a kind that is a link is named', async () => {
        // Given - a plugin beside a file past the most bytes read, and plugins that become a link
        const { above, beside, real } = await carried();
        lay(join(real, 'plugins/lint/large'), 'x'.repeat(1_100_000));

        // When - the plugin is read, then the large file, then the plugin through the link
        const [, found] = await beside.plugin(context, '@fleet/lint');
        const large = await beside.file(context, '@fleet/lint', 'large').catch(String);
        renameSync(join(real, 'plugins'), join(above, 'plugins'));
        symlinkSync(join(above, 'plugins'), join(real, 'plugins'));
        const linked = await beside.plugin(context, '@fleet/lint').catch(String);

        // Then - only the read of the large file is refused, by its name, and the link is what is said
        expect(found).toBe(true);
        expect(large).toContain('plugins/lint/large');
        expect(linked).toContain(`${join(real, 'plugins')} is a link`);
    });
});
