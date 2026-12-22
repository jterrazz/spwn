import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { cleared } from './__setup__/ground.ts';
import {
    app,
    confirmed,
    laid,
    macOf,
    processOf,
    saysKept,
    there,
    uninstalled,
} from './__setup__/placing.ts';

afterEach(() => {
    cleared();
});

describe('apart', () => {
    test('an app run from any other folder is kept with its link: the question, the plan and the answer say so by its path', async () => {
        // Given - the app in the downloads of the home, linked, and what Spwn keeps there
        const mac = macOf();
        const folder = join(mac.home, 'Downloads');
        const cli = laid(mac, folder, 'sh.spwn.next');
        const state = join(mac.home, '.local/state/spwn-next');
        mkdirSync(state, { mode: 0o700, recursive: true });
        symlinkSync(cli, mac.link);

        // When - its word is asked, it is planned, then confirmed
        const asked = await uninstalled(mac, mac.link);
        const plan = await uninstalled(mac, mac.link, '--plan');
        const run = await uninstalled(mac, mac.link, ...confirmed);

        // Then - none says the app goes, each says where it and its link stay and how to remove it, and the state is gone
        const at = join(folder, app);
        expect([asked.exit, plan.exit, run.exit]).toStrictEqual([2, 0, 0]);
        expect(
            [asked.said, plan.said, run.said].map((said) => saysKept(said, mac, at)),
        ).toStrictEqual([false, true, true].map((named) => ({ goes: false, named })));
        expect(asked.said).toContain('the app of Spwn and its command on PATH stay');
        expect(run.said).toMatch(/Move Spwn Next to the Trash in Finder"\s*\}\s*\]\s*\}\s*$/u);
        expect([cli, mac.link, state].map(there)).toStrictEqual([true, true, false]);
    });

    test('an app run from any other folder beside an installed copy refuses the uninstall by both paths', async () => {
        // Given - an installed app, and the same app run from the downloads of the home
        const mac = macOf();
        const installed = laid(mac, mac.own, 'sh.spwn.next');
        const cli = laid(mac, join(mac.home, 'Downloads'), 'sh.spwn.next');

        // When - the uninstall is confirmed from the second
        const run = await uninstalled(mac, cli, ...confirmed);

        // Then - it is refused by both, and both stand
        const names = ['engine.two-copies', join(mac.home, 'Downloads', app), join(mac.own, app)];
        expect([run.exit, names.filter((name) => run.said.includes(name))]).toStrictEqual([
            2,
            names,
        ]);
        expect([there(installed), there(cli)]).toStrictEqual([true, true]);
    });

    test('a reader of signatures that never answers is waited for once by the question, the plan and the run together', async () => {
        // Given - the app linked, on a Mac whose reader of signatures never answers
        const mac = macOf();
        const cli = laid(mac, mac.shared);
        mac.signed.set(join(mac.shared, app), new Promise<string>(() => {}));
        symlinkSync(cli, mac.link);
        const ask = await processOf(mac, mac.link);

        // When - one process asks the word, plans, then runs
        const asked = await ask();
        const plan = await ask('--plan');
        const run = await ask(...confirmed);

        // Then - the signature was asked once, and the app is kept with its link
        expect([asked.exit, plan.exit, run.exit]).toStrictEqual([2, 0, 0]);
        expect(mac.read).toStrictEqual([join(mac.shared, app)]);
        expect([there(cli), there(mac.link)]).toStrictEqual([true, true]);
    });

    test('a signature that held for the question is read again before the app is taken away', async () => {
        // Given - the app validly signed, linked, and its word asked
        const mac = macOf();
        const cli = laid(mac, mac.shared, 'sh.spwn.next');
        symlinkSync(cli, mac.link);
        const ask = await processOf(mac, mac.link);
        const asked = await ask();

        // When - the app is replaced by another program's, then the same process runs
        mac.signed.set(join(mac.shared, app), 'com.other.app');
        const run = await ask(...confirmed);

        // Then - the word was asked for the app, and the run kept it with its link
        expect(asked.said).toContain('uninstall: the app of Spwn, its command on PATH, and');
        expect([run.exit, there(cli), there(mac.link)]).toStrictEqual([0, true, true]);
    });
});
