import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import type { Fetched, Home } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import { cleared, laid, mac } from '../../../__tests__/storage/homes.ts';
import { storage } from '../../../extension.ts';
import { storage as drawn } from '../../../internal/application/page.ts';

const ours: Fetched = { ours: true, source: 'ghcr.io/x/ubuntu@sha256:aa', taken: 5120 };
const byHand = 'Spwn did not fetch it; to take it away, delete the folder ~/kept';
const theirs: Fetched = {
    machines: ['dev'],
    ours: false,
    source: 'ghcr.io/x/macos@sha256:bb',
    stays: byHand,
    taken: 2048,
};

const fails = async () => await Promise.reject(new Error('tart is closed'));

const half =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n';

// value: This Mac, whose engine keeps the images given beside those in use, and the sources a free was handed.
async function here(
    left: readonly Fetched[],
    used: readonly Pick<Fetched, 'source' | 'taken'>[] = [],
): Promise<{ readonly freed: string[]; readonly machine: Machine }> {
    const root = laid({});
    const freed: string[] = [];
    let kept = left;
    const machine = newMachine(mac, storage(), 'linux')
        .homed(root)
        .answer(half, 0, 'df', '-Pk', '/')
        .answer(`${root}\n`, 0, 'printenv', 'HOME');
    const home = await machine.home();
    const fetched: NonNullable<Home['fetched']> = {
        all: async () => await Promise.resolve([...used, ...kept]),
        free: async (_context, sources) => {
            freed.push(...sources);
            kept = kept.filter((one) => !sources.includes(one.source));
            return await Promise.resolve(sources);
        },
        list: async () => await Promise.resolve(kept),
    };
    Object.assign(machine, { home: async () => await Promise.resolve({ ...home, fetched }) });
    return { freed, machine };
}

describe('left', () => {
    afterEach(settled);

    afterAll(cleared);

    test('the images nothing uses are said with what they take and whose they are, and drawn', async () => {
        // Given - one Spwn fetched, and one Spwn did not fetch, which dev shares
        const { machine } = await here([ours, theirs]);

        // When - the storage of This Mac is read, and drawn
        const [exit, answer] = await machine.command('storage', 'show', '--on', mac);
        const page = JSON.stringify(drawn(answer));

        // Then - both are named, and the act frees the 5 GB of the first alone
        expect([exit, JSON.parse(answer)]).toMatchObject([
            0,
            {
                left: [
                    { ours: true, size: 5120, source: ours.source },
                    { machines: ['dev'], ours: false, source: theirs.source, stays: byHand },
                ],
            },
        ]);
        expect(page).toContain('Free 5 GB of images');
        expect(page).toContain(byHand);
        expect(page).not.toContain('dev may share');
    });

    test('a free of the images deletes those Spwn fetched, once a yes is said, and no folder', async () => {
        // Given - both
        const { freed, machine } = await here([ours, theirs]);

        // When - it is asked with no yes, then planned, then with one
        const asked = ['storage', 'free', '--on', mac, '--folder', 'images'];
        const [unsaid] = await machine.command(...asked);
        const before = [...freed];
        const [planned, plan] = await machine.command(...asked, '--plan');
        const [done, answer] = await machine.command(...asked, '--yes');

        // Then - the plan names what goes and what stays, and the yes takes the first alone
        expect([unsaid, before, planned, done, answer, freed]).toStrictEqual([
            2,
            [],
            0,
            0,
            '{"machine":"This Mac","free":5120}\n',
            [ours.source],
        ]);
        expect(plan).toContain(`Delete the fetched image ${ours.source}: 5120 MB`);
        expect(plan).toContain(`Leave the fetched image ${theirs.source}: ${byHand}`);
        expect(machine.ran).toStrictEqual(['df -Pk /']);
    });

    test('one a machine may share the disk of is named with it, offered to nobody, and promises no size', async () => {
        // Given - an image Spwn fetched that dev may share, and one whose machines could not be read
        const { freed, machine } = await here([
            { ...ours, machines: ['dev'], stays: 'dev may share its disk' },
            { ...ours, machines: [], source: 'ghcr.io/x/debian@sha256:cc', stays: 'unread' },
        ]);

        // When - the storage is read and drawn, then the free is planned and carried out
        const [, answer] = await machine.command('storage', 'show', '--on', mac);
        const page = JSON.stringify(drawn(answer));
        const asked = ['storage', 'free', '--on', mac, '--folder', 'images'];
        const [, plan] = await machine.command(...asked, '--plan');
        await machine.command(...asked, '--yes');

        // Then - each says what holds it, with no size and no act, and nothing went
        expect(JSON.parse(answer)).toHaveProperty('left', [
            { machines: ['dev'], ours: true, source: ours.source, stays: 'dev may share its disk' },
            { machines: [], ours: true, source: 'ghcr.io/x/debian@sha256:cc', stays: 'unread' },
        ]);
        expect(page).toMatch(/dev may share its disk.*unread/su);
        expect(page).not.toMatch(/of images|Free the images/u);
        expect(plan).toContain(`Leave the fetched image ${ours.source}: dev may share its disk`);
        expect(freed).toStrictEqual([]);
    });

    test('what the fetched images take is said whole, apart from what a free gives back, and never a shared one', async () => {
        // Given - 5,061 and 31,160 MB in use, then one a free takes, and one dev shares
        const used = [
            { source: 'ghcr.io/x/u@sha256:dd', taken: 5061 },
            { source: 'ghcr.io/x/m@sha256:ee', taken: 31_160 },
        ];
        const read = async (left: readonly Fetched[], more = used) => {
            const { machine } = await here(left, more);
            const [, answer] = await machine.command('storage', 'show', '--on', mac);
            return JSON.parse(answer) as unknown;
        };

        // Then - all of them are counted, what goes alone is given back, and one not sized is said
        expect([
            await read([]),
            await read([ours, theirs]),
            await read([{ ours: true, source: ours.source }]),
        ]).toMatchObject([
            { fetched: { frees: 0, size: 36_221 }, images: 36_221 },
            { fetched: { frees: 5120, size: 43_389 }, images: 43_389 },
            { fetched: { size: 36_221, unsized: 1 }, images: 36_221 },
        ]);
    });

    test('fetched images that cannot be read are left out, never said zero', async () => {
        // Given - This Mac, whose engine cannot list what it fetched
        const { machine } = await here([]);
        const home = await machine.home();
        const fetched = { all: fails, free: fails, list: fails };
        Object.assign(machine, { home: async () => await Promise.resolve({ ...home, fetched }) });

        // When - its storage is read
        const [exit, answer] = await machine.command('storage', 'show', '--on', mac);

        // Then - the disk is said, with no figure of the images
        expect([exit, JSON.parse(answer)]).toMatchObject([0, { free: 5120 }]);
        expect(answer).not.toMatch(/"images"|"fetched"/u);
    });

    test('another machine keeps none, so a free of them there runs nothing', async () => {
        // Given - a guest
        const dev = newMachine('dev', storage());

        // When - the images are asked to go there
        const asked = ['storage', 'free', '--on', 'dev', '--folder', 'images', '--yes'];
        const [exit, , refused] = await dev.command(...asked);

        // Then - it is refused before anything ran
        expect([exit, dev.ran]).toStrictEqual([2, []]);
        expect(refused).toMatch(/^storage\.home-cache:/u);
    });
});
