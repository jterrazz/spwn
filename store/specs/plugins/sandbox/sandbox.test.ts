import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const store = join(import.meta.dir, '../../../machines/plugins');
const read = (file: string) => readFileSync(join(store, file), 'utf8');

// value: every script of the store, by its path.
const scripts = readdirSync(store, { encoding: 'utf8', recursive: true })
    .filter((file) => file.endsWith('.sh'))
    .toSorted();

describe('sandbox', () => {
    // invariant: the browser of a job keeps its sandbox wherever Spwn starts it, the check first: a check that turned it off
    // said that a browser works which opened no page for its person.
    test.each(scripts)('%s starts no browser without its sandbox', (file) => {
        // Given - the lines of a script
        const lines = read(file).split('\n');

        // Then - none turns the sandbox off
        expect(
            lines.filter((line) => /no-sandbox|disable-setuid-sandbox/u.test(line)),
        ).toStrictEqual([]);
    });

    test('the check of the browser opens a page as its person does, by agent-browser', () => {
        // Given - the arm of the check
        const arm =
            /^ {8}browser-ready\)\n(?<arm>[\s\S]*?);;$/mu.exec(
                read('job-workspace/scripts/install.sh'),
            )?.groups?.arm ?? '';

        // Then - it opens the page there too
        expect(arm).toMatch(/\$bin\/agent-browser" open/u);
    });

    // value: the plugin that lays the browser and lets it make its sandbox, and the folder it lays it in.
    const script = read('browser-sandbox/scripts/install.sh');
    const root = /^root=(?<path>\S+)$/mu.exec(script)?.groups?.path ?? '';

    // invariant: a right given by path is worth what the path is: this one names one program, in a folder of the
    // administrator, and no home, no pattern and no variable that a person could fill.
    test('the browser asks for its right, which an administrator gives to that one program', () => {
        // Given - the sum of what lays the browser
        const sum = createHash('sha256')
            .update(script.replace(root, root.replace(/[\da-f]{8}$/u, '')))
            .digest('hex')
            .slice(0, 8);

        // Then - the folder is named by it, below one that only root writes, and the limit is read and never written
        expect(root).toMatch(/^\/opt\/spwn\/browser-shell-\d+-[\da-f]{8}$/u);
        expect(root).toEndWith(`-${sum}`);
        expect(script.match(/^profile \S+ .*$/gmu)).toStrictEqual([
            'profile spwn-browser-shell $root/chrome-linux/headless_shell flags=(unconfined) {',
        ]);
        expect(script).not.toMatch(/HOME|SUDO_USER|getent|~\/|sysctl|> *"?\$limit/u);
    });

    test('that right is a step of the administrator, with a removal of its own', () => {
        // Given - the plugin's file
        const manifest = read('browser-sandbox.yaml');

        // Then - it is seen by its last mark
        expect(manifest).toContain('sudo: true');
        expect(manifest).toContain('removed-by: scripts/remove.sh');
        expect(manifest).toContain(`installed-if: { path: ${root}/.whole }`);
    });

    test('the command of the person leads to that program and to no copy of it', () => {
        // Given - the plugin that gives the command
        const linking = read('browser-shell/scripts/install.sh');

        // Then - it needs the other, links to its browser and fetches none
        expect(read('browser-shell.yaml')).toContain("- '@spwn/browser-sandbox'");
        expect(linking).toContain(`\nbrowser=${root}/chrome-linux/headless_shell\n`);
        expect(linking).not.toContain('https://');
    });
});
