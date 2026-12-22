import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { cleared, laid, listing, madeHome, mountedAt, swapped, textOf } from './__setup__/guest.ts';

const context = background();

const root = '22 1 0:21 / / rw - ext4 /dev/sda1 rw\n';

const renamed = '/bin/mv -- "$f" "$d"';

const inIt = 'system.other-disk: dev: .npm: something is mounted in it';
const inMoved = 'system.other-disk: dev: .npm moved: something is mounted in it';

// value: a home with a folder that holds one, and the file that stands for its list of mounts.
function home(): { readonly at: string; readonly list: string } {
    const at = madeHome();
    laid(at, { '.npm/a': 'x', '.npm/mnt/theirs': 'theirs' });
    return { at, list: join(at, 'mounts') };
}

async function refusal(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'kept';
    } catch (error) {
        return from(error).message;
    }
}

function hidden(at: string): readonly string[] {
    return readdirSync(at).filter((name) => /\.(?:erased|moving)\./u.test(name));
}

describe('mounted', () => {
    afterEach(settled);

    afterAll(cleared);

    test('a folder with a mount in it, or at it, is neither erased nor moved, and one beside it changes nothing', async () => {
        // Given - a list with a mount in the folder, one with a mount at it, and one with a mount beside it
        const { at, list } = home();
        const door = listing(at, list);
        const said: string[] = [];

        // When - it is erased and moved under the first two, then erased under the third
        for (const place of ['.npm/mnt', '.npm']) {
            writeFileSync(list, root + mountedAt(join(at, place)));
            said.push(
                await refusal(door.erase(context, '.npm')),
                await refusal(door.move(context, '.npm', 'moved')),
            );
        }
        const whole = [textOf(at, '.npm/a'), textOf(at, '.npm/mnt/theirs'), hidden(at)];
        writeFileSync(list, root + mountedAt(join(at, '.npmrc')));
        const beside = await refusal(door.erase(context, '.npm'));

        // Then - each is refused with every file there, and the last one goes
        expect(said).toStrictEqual([inIt, inMoved, inIt, inMoved]);
        expect(whole).toStrictEqual(['x', 'theirs', []]);
        expect([beside, existsSync(join(at, '.npm'))]).toStrictEqual(['kept', false]);
    });

    test('a list that is not there, empty or cut is a doubt, and the folder stays', async () => {
        // Given - a list that is not there, then two that do not tell what is mounted
        const { at, list } = home();
        const door = listing(at, list);
        const said = [await refusal(door.erase(context, '.npm'))];

        // When - it is erased under each
        for (const text of ['', `${root}30 22 0:21 /mine`]) {
            writeFileSync(list, text);
            said.push(await refusal(door.erase(context, '.npm')));
        }

        // Then - each is refused, and every file is there
        const unread = 'system.other-disk: dev: .npm: what is mounted there could not be read';
        expect(said).toStrictEqual([unread, unread, unread]);
        expect(textOf(at, '.npm/mnt/theirs')).toBe('theirs');
    });

    test('a mount that appears once the folder is renamed away gives it its name back', async () => {
        // Given - a mount made in the folder right after its rename
        const { at, list } = home();
        writeFileSync(list, root);
        const mount = mountedAt('$d/mnt').trim();
        const door = listing(at, list, [renamed, `{ ${renamed}; echo "${mount}" >> '${list}'; }`]);

        // When - it is erased
        const said = await refusal(door.erase(context, '.npm'));

        // Then - it is refused, whole at its name, and nothing is left aside
        expect([said, textOf(at, '.npm/mnt/theirs'), hidden(at)]).toStrictEqual([
            inIt,
            'theirs',
            [],
        ]);
    });

    test('a move copies nothing of a folder with a mount in it, and keeps the source of one mounted in since', async () => {
        // Given - a mount in the folder, then one made in it once its copy landed
        const { at, list } = home();
        writeFileSync(list, root + mountedAt(join(at, '.npm/mnt')));
        const copy = '/bin/cp -Rp -- "$f" "$n"';
        const copying = listing(at, list, [copy, `echo copied > "$h/copied"; ${copy}`]);
        const landed = '/usr/bin/diff -r -- "$f" "$t" > /dev/null || exit 81';
        const mount = mountedAt('$f/mnt').trim();
        const late = listing(at, list, [landed, `${landed}; echo "${mount}" >> '${list}'`]);

        // When - it is moved under each
        const first = await refusal(copying.move(context, '.npm', 'moved'));
        const copied = existsSync(join(at, 'copied'));
        writeFileSync(list, root);
        const second = await refusal(late.move(context, '.npm', 'moved'));

        // Then - nothing was copied under the first, and the second kept the source whole
        expect([first, copied]).toStrictEqual([inMoved, false]);
        expect([second, textOf(at, '.npm/mnt/theirs')]).toStrictEqual([
            'system.changed: dev: .npm moved',
            'theirs',
        ]);
    });

    test('an erase that stops midway names what is left and the way out', async () => {
        // Given - a removal that fails
        const { at, list } = home();
        writeFileSync(list, root);
        const door = listing(at, list, ['/bin/rm -rf -- "$d"', 'false']);

        // When - the folder is erased
        const said = await refusal(door.erase(context, '.npm'));

        // Then - the folder it left is the one it names
        const [left = ''] = hidden(at);
        expect(left).toMatch(/^\.\.npm\.erased\.\d+$/u);
        expect(said).toBe(
            `system.failed: dev: .npm: what is left of it is ~/${left}; unmount what is mounted in it, then remove it by hand`,
        );
    });

    test('another folder that cannot be given its name back is said whole, never a rest to remove', async () => {
        // Given - another folder put at the name right before the rename, and a third right after it
        const { at, list } = home();
        writeFileSync(list, root);
        const door = listing(at, list, [
            renamed,
            `{ /bin/mv -- "$f" "$f.first"; /bin/mkdir -- "$f"; echo b > "$f/b"; ${renamed}; /bin/mkdir -- "$f"; }`,
        ]);

        // When - the folder is erased
        const said = await refusal(door.erase(context, '.npm'));

        // Then - each folder is whole, and the other one is named with its way back
        const [left = ''] = hidden(at);
        expect([textOf(at, `${left}/b`), textOf(at, '.npm.first/a')]).toStrictEqual(['b\n', 'x']);
        expect(said).toBe(
            `system.failed: dev: .npm: another folder took its name meanwhile and is whole at ~/${left}; give it its name back by hand`,
        );
    });

    test('a folder that moved behind a link back to it is not said erased', async () => {
        // Given - the folder moved aside, and a link back to it at its name, once the erase judged it
        const { at } = home();
        const linked = swapped(at, '/bin/ln -s "$f.first" "$f"');

        // When - it is erased
        const said = await refusal(linked.erase(context, '.npm'));

        // Then - refused as changed, and the folder is whole
        expect([said, textOf(at, '.npm.first/a')]).toStrictEqual([
            'system.changed: dev: .npm',
            'x',
        ]);
    });
});
