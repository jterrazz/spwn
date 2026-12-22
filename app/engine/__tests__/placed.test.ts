import { realKernel, unsigned } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    renameSync,
    rmdirSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { alone } from '../alone.ts';
import { cleared, short } from './__setup__/ground.ts';

afterEach(() => {
    cleared();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const app = 'Spwn Next.app';
const inside = 'Contents/Resources/bin/spwn';

// value: a Mac of the proof's own: the folder of the apps every account shares, the home and its own folder of apps,
// the identifier each app is validly signed as, and the link of the command.
type Mac = {
    readonly home: string;
    readonly link: string;
    readonly own: string;
    readonly shared: string;
    readonly signed: Map<string, Error | string>;
};

function macOf(): Mac {
    const root = short();
    const home = join(root, 'home');
    const link = join(home, '.local/bin/spwn-next');
    mkdirSync(join(root, 'Applications'), { mode: 0o700 });
    mkdirSync(join(home, 'Applications'), { mode: 0o700, recursive: true });
    mkdirSync(dirname(link), { mode: 0o700, recursive: true });
    const own = join(home, 'Applications');
    return { home, link, own, shared: join(root, 'Applications'), signed: new Map() };
}

// value: an app laid in a folder, signed as `identifier` when one is given, and the command line inside it.
function laid(mac: Mac, folder: string, identifier?: string, name = app): string {
    const cli = join(folder, name, inside);
    mkdirSync(dirname(cli), { mode: 0o700, recursive: true });
    writeFileSync(cli, 'command');
    if (identifier !== undefined) {
        mac.signed.set(join(folder, name), identifier);
    }
    return cli;
}

// value: what the closed command line run from `executable` answers an uninstall, its two streams as one.
async function uninstalled(
    mac: Mac,
    executable: string,
    ...words: readonly string[]
): Promise<{ readonly exit: number; readonly said: string }> {
    const calls = await alone({
        applications: mac.shared,
        cwd: mac.home,
        executable,
        home: mac.home,
        kernel,
        mac: true,
        signatures: {
            identifier: async (_context, path) => {
                const identifier = mac.signed.get(path);
                if (identifier instanceof Error) {
                    throw identifier;
                }
                if (identifier === undefined) {
                    throw unsigned.of(`${path}: code object is not signed at all`);
                }
                return await Promise.resolve(identifier);
            },
        },
    });
    const program = new Program({ calls, name: 'spwn-next' });
    const [exit, out, refused] = await program.told(background(), [
        'engine',
        'uninstall',
        ...words,
    ]);
    return { exit, said: `${out}${refused}` };
}

const confirmed = ['--confirm', 'uninstall'];
const there = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

describe('placed', () => {
    test.each(['shared', 'own'] as const)(
        'the closed uninstall takes away the app of its channel from the %s folder of the apps, and its link',
        async (where) => {
            // Given - the app in one of the two folders, linked, beside the app of the other channel
            const mac = macOf();
            const cli = laid(mac, mac[where], 'sh.spwn.next');
            const release = laid(mac, mac[where], 'sh.spwn.app', 'Spwn.app');
            symlinkSync(cli, mac.link);

            // When - the owner reads the plan, then confirms
            const plan = await uninstalled(mac, mac.link, '--plan');
            const made = existsSync(join(mac.home, '.local/state'));
            const run = await uninstalled(mac, mac.link, ...confirmed);

            // Then - the plan named both and made nothing; both are gone, and the other channel's app stays
            expect([plan.exit, made, run.exit]).toStrictEqual([0, false, 0]);
            expect(JSON.parse(plan.said)).toMatchObject({
                writes: expect.arrayContaining([mac.link, join(mac[where], app)]) as unknown,
            });
            expect([there(mac.link), readdirSync(mac[where])]).toStrictEqual([false, ['Spwn.app']]);
            expect(existsSync(release)).toBe(true);
        },
    );

    test.each([
        ['signed as Spwn', 'sh.spwn.next'],
        ['whose signature does not hold', undefined],
    ])(
        'a second copy %s in the other folder refuses the uninstall and its plan by both paths, and nothing is taken',
        async (_said, identifier) => {
            // Given - the app in both folders, and what Spwn keeps in the home
            const mac = macOf();
            const cli = laid(mac, mac.shared, 'sh.spwn.next');
            const second = laid(mac, mac.own, identifier);
            const state = join(mac.home, '.local/state/spwn-next');
            mkdirSync(state, { mode: 0o700, recursive: true });
            symlinkSync(cli, mac.link);

            // When - it is planned, then confirmed
            const plan = await uninstalled(mac, mac.link, '--plan');
            const run = await uninstalled(mac, mac.link, ...confirmed);

            // Then - each is refused, naming both, and everything stands
            const names = ['engine.two-copies', join(mac.shared, app), join(mac.own, app)];
            const told = [plan, run].map(({ exit, said }) => [
                exit,
                names.filter((name) => said.includes(name)),
            ]);
            expect(told).toStrictEqual([
                [2, names],
                [2, names],
            ]);
            expect([cli, second, state, mac.link].map(there)).toStrictEqual([
                true,
                true,
                true,
                true,
            ]);
        },
    );

    test('one folder of the apps reached by two roads holds one app, and it is taken away', async () => {
        // Given - the folder of the home that is a link to the shared one, where the app lies
        const mac = macOf();
        const cli = laid(mac, mac.shared, 'sh.spwn.next');
        mac.signed.set(join(mac.own, app), 'sh.spwn.next');
        rmdirSync(mac.own);
        symlinkSync(mac.shared, mac.own);
        symlinkSync(cli, mac.link);

        // When - it is planned, then confirmed
        const plan = await uninstalled(mac, mac.link, '--plan');
        const run = await uninstalled(mac, mac.link, ...confirmed);

        // Then - neither sees a second copy, and the app and its link are gone
        expect([plan.exit, run.exit]).toStrictEqual([0, 0]);
        expect([there(cli), there(mac.link)]).toStrictEqual([false, false]);
    });

    test('a signature that cannot be read is no proof: the app and its link are kept and said, and the rest goes', async () => {
        // Given - the app linked, what Spwn keeps in the home, and a Mac whose reader of signatures does not run
        const mac = macOf();
        const cli = laid(mac, mac.shared);
        mac.signed.set(join(mac.shared, app), new Error('codesign: no such file or directory'));
        const state = join(mac.home, '.local/state/spwn-next');
        mkdirSync(state, { mode: 0o700, recursive: true });
        symlinkSync(cli, mac.link);

        // When - it is planned, then confirmed
        const plan = await uninstalled(mac, mac.link, '--plan');
        const run = await uninstalled(mac, mac.link, ...confirmed);

        // Then - both go through, the app and its link stand, and the state is gone
        expect([plan.exit, run.exit]).toStrictEqual([0, 0]);
        expect(run.said).toContain(join(mac.shared, app));
        expect([cli, mac.link, state].map(there)).toStrictEqual([true, true, false]);
    });

    test("another program's app under the same name in the other folder is no copy, and is never touched", async () => {
        // Given - Spwn's app, and an app of its name another program validly signed
        const mac = macOf();
        const cli = laid(mac, mac.shared, 'sh.spwn.next');
        const theirs = laid(mac, mac.own, 'com.other.app');
        symlinkSync(cli, mac.link);

        // When - the uninstall is confirmed
        const run = await uninstalled(mac, mac.link, ...confirmed);

        // Then - Spwn's app alone is gone
        expect([run.exit, there(join(mac.shared, app)), there(theirs)]).toStrictEqual([
            0,
            false,
            true,
        ]);
        expect(run.said).not.toContain(join(mac.own, app));
    });

    test.each([
        ['whose signature does not hold', undefined],
        ['signed as the other channel', 'sh.spwn.app'],
        ['signed as another program', 'com.other.app'],
    ])('an app %s is kept with its link, and said', async (_said, identifier) => {
        // Given - an app under the name of this channel, which its signature does not prove
        const mac = macOf();
        const cli = laid(mac, mac.shared, identifier);
        symlinkSync(cli, mac.link);

        // When - it is planned, then confirmed
        const plan = await uninstalled(mac, mac.link, '--plan');
        const run = await uninstalled(mac, mac.link, ...confirmed);

        // Then - the plan takes neither and says the app stays, and the run leaves both and says where the app is
        const at = join(mac.shared, app);
        expect([plan.exit, run.exit]).toStrictEqual([0, 0]);
        const { steps, writes } = JSON.parse(plan.said) as Record<string, readonly string[]>;
        expect(writes).not.toContain(at);
        expect(writes).not.toContain(mac.link);
        expect(steps?.filter((step) => step.startsWith('take away the app'))).toStrictEqual([]);
        expect(steps?.filter((step) => step.startsWith(`leave ${at}`))).toHaveLength(1);
        expect(JSON.parse(run.said)).toMatchObject({
            left: expect.arrayContaining([
                expect.objectContaining({ path: at }) as unknown,
            ]) as unknown,
        });
        expect([there(cli), there(mac.link)]).toStrictEqual([true, true]);
    });

    test('an app run from any other folder is not taken for the installed one', async () => {
        // Given - the app moved out of the two folders
        const mac = macOf();
        laid(mac, mac.shared, 'sh.spwn.next');
        const moved = join(mac.home, app);
        renameSync(join(mac.shared, app), moved);
        mac.signed.set(moved, 'sh.spwn.next');

        // When - it is planned
        const plan = await uninstalled(mac, join(moved, inside), '--plan');

        // Then - no app is named
        expect(plan.exit).toBe(0);
        expect(plan.said).not.toContain(app);
    });
});
