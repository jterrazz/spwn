import { appendFileSync, linkSync, statSync, truncateSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import type { Disk } from '../../../__tests__/environment/disk.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { told } from '../../../__tests__/hypervisor/told.ts';

const context = background();
const mebi = 1024 * 1024;

// value: more than the 64 MiB read of a console, a hole but for its last lines.
const long = 200 * mebi;
const last = 'cut line\nthe last boot\n';

// value: a console a guest wrote for weeks, its length its own and its bytes a hole up to its last lines.
function written(folder: Disk, name: string): void {
    folder.lay(`consoles/${name}`, '', 0o600);
    truncateSync(join(folder.root, 'consoles', name), long);
    appendFileSync(join(folder.root, 'consoles', name), last);
}

function sizeOf(folder: Disk, name: string): number {
    return folder.there(`consoles/${name}`)
        ? statSync(join(folder.root, 'consoles', name)).size
        : -1;
}

// value: the adapter over a disk, whose `tart` says yes to all but a run, which ends at once.
async function hosted() {
    const folder = await disk();
    const [technology, runner] = told((command) =>
        command.args?.[0] === 'run'
            ? { errors: 'ended\n', exit: 1, output: '' }
            : { errors: '', exit: 0, output: '' },
    );
    technology.reads(folder.files);
    return { folder, runner, technology };
}

describe('long', () => {
    test('a guest whose console passed what is read of one starts, and its console is emptied first', async () => {
        // Given - a console of 200 MiB
        const { folder, runner, technology } = await hosted();
        written(folder, 'dev');

        // When - the guest is started
        await code(technology.boot(context, 'dev', []));

        // Then - tart was asked to run it, over an empty console closed to others
        expect(runner.asked().filter(({ args }) => args?.[0] === 'run')).toHaveLength(1);
        expect([sizeOf(folder, 'dev'), folder.modeOf('consoles/dev')]).toStrictEqual([0, 0o600]);
    });

    test('a console past what is read of one is read by its end, from a whole line on', async () => {
        // Given - a console of 200 MiB whose hole ends in the middle of a line
        const { folder, technology } = await hosted();
        written(folder, 'dev');

        // When - it is read
        const { console } = await technology.console(context, 'dev');

        // Then - its last whole line alone
        expect(console).toBe('the last boot\n');
    });

    test('a rename carries the end of a long console over another long one, and a deletion leaves none', async () => {
        // Given - two consoles of 200 MiB
        const { folder, technology } = await hosted();
        written(folder, 'dev');
        written(folder, 'build');

        // When - one guest takes the name of the other, long gone, and is deleted after
        await technology.rename(context, 'dev', 'build');
        const carried = await technology.console(context, 'build');
        const renamed = [sizeOf(folder, 'dev'), sizeOf(folder, 'build')];
        await technology.delete(context, 'build');

        // Then - the end went with it, no more than is read, and nothing is left of it
        expect([carried.console.endsWith('the last boot\n'), ...renamed]).toStrictEqual([
            true,
            -1,
            64 * mebi,
        ]);
        expect(sizeOf(folder, 'build')).toBe(-1);
    });

    test('a link and a file of two names at a console are never emptied, and their guests are not run', async () => {
        // Given - two files that are no console, one linked to and one given a second name where a console goes
        const { folder, runner, technology } = await hosted();
        folder.lay('mine', 'mine', 0o600).lay('kept', 'kept', 0o600);
        folder.link('consoles/dev', join(folder.root, 'mine'));
        linkSync(join(folder.root, 'kept'), join(folder.root, 'consoles', 'build'));

        // When - each guest is started, then deleted
        const started = [
            await code(technology.boot(context, 'dev', [])),
            await code(technology.boot(context, 'build', [])),
        ];
        await code(technology.delete(context, 'dev'));
        await code(technology.delete(context, 'build'));

        // Then - each start is refused before tart, and both files hold what they held
        expect(started).toStrictEqual(['system.link', 'system.two-names']);
        expect(runner.asked().filter(({ args }) => args?.[0] === 'run')).toStrictEqual([]);
        const held = ['mine', 'kept'].map((name) => folder.holds(name).bytes);
        expect(held.map((bytes) => new TextDecoder().decode(bytes))).toStrictEqual([
            'mine',
            'kept',
        ]);
    });
});
