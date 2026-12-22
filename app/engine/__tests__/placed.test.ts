import { chmodSync, existsSync, mkdirSync, readdirSync, rmdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { cleared } from './__setup__/ground.ts';
import { app, confirmed, inside, laid, macOf, there, uninstalled } from './__setup__/placing.ts';

afterEach(() => {
    cleared();
});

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
            const asked = await uninstalled(mac, mac.link);
            const run = await uninstalled(mac, mac.link, ...confirmed);

            // Then - the word is asked for the app too, the plan named both and made nothing; both are gone, and the other channel's app stays
            expect([plan.exit, made, run.exit]).toStrictEqual([0, false, 0]);
            expect(JSON.parse(plan.said)).toMatchObject({
                writes: expect.arrayContaining([mac.link, join(mac[where], app)]) as unknown,
            });
            expect([there(mac.link), readdirSync(mac[where])]).toStrictEqual([false, ['Spwn.app']]);
            expect(existsSync(release)).toBe(true);
            expect(asked.said).toContain('uninstall: the app of Spwn, its command on PATH, and');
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

    test.each([
        ['cannot be read', new Error('codesign: no such file or directory')],
        ['is never answered', new Promise<string>(() => {})],
    ])(
        'a signature that %s is no proof: the app and its link are kept and said, and the rest goes',
        async (_said, answer) => {
            // Given - the app linked, what Spwn keeps in the home, and a Mac whose reader of signatures gives no answer
            const mac = macOf();
            const cli = laid(mac, mac.shared);
            mac.signed.set(join(mac.shared, app), answer);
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
        },
    );

    test.each([
        ['whose folder belongs to the system', '.', undefined],
        ['holding a file of another account', join(app, inside), undefined],
        ['whose folder this account cannot write', '.', 0o500],
        ['whose folder every account can write', '.', 0o777],
        ['holding a folder its owner cannot write', join(app, 'Contents'), 0o500],
    ])(
        'an app %s is kept with its link before anything goes, said with the gesture that works, and the rest goes',
        async (_said, part, mode) => {
            // Given - Spwn's own app, which this account cannot take away, linked, and what Spwn keeps in the home
            const mac = macOf();
            const cli = laid(mac, mac.shared, 'sh.spwn.next');
            const state = join(mac.home, '.local/state/spwn-next');
            mkdirSync(state, { mode: 0o700, recursive: true });
            symlinkSync(cli, mac.link);
            const closed = join(mac.shared, part);
            if (mode === undefined) {
                mac.foreign.add(closed);
            } else {
                chmodSync(closed, mode);
            }

            // When - its word is asked, it is planned, then confirmed
            const asked = await uninstalled(mac, mac.link);
            const plan = await uninstalled(mac, mac.link, '--plan');
            const run = await uninstalled(mac, mac.link, ...confirmed);
            chmodSync(closed, 0o700);

            // Then - both say the app stays and how to remove it; it stands whole with its link, and the state is gone
            const at = join(mac.shared, app);
            expect([asked.exit, plan.exit, run.exit]).toStrictEqual([2, 0, 0]);
            expect([
                asked.said.includes('the app of Spwn and its command on PATH stay'),
                asked.said.includes('uninstall: the app of Spwn'),
                plan.said.includes(`leave ${at}: `),
                plan.said.includes('take away the app'),
            ]).toStrictEqual([true, false, true, false]);
            expect(run.said).toMatch(/Move Spwn Next to the Trash in Finder"\s*\}\s*\]\s*\}\s*$/u);
            expect([cli, mac.link, state].map(there)).toStrictEqual([true, true, false]);
        },
    );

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
        const taken = [`"${at}"`, `"${mac.link}"`, 'take away the app', 'take away the link'];
        expect(taken.filter((words) => plan.said.includes(words))).toStrictEqual([]);
        expect(plan.said).toContain(`leave ${at}: `);
        expect(JSON.parse(run.said)).toMatchObject({
            left: expect.arrayContaining([
                expect.objectContaining({ path: at }) as unknown,
            ]) as unknown,
        });
        expect([there(cli), there(mac.link)]).toStrictEqual([true, true]);
    });
});
