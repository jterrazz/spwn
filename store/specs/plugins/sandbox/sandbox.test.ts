import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const store = join(import.meta.dir, '../../../plugins');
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

    test('the browser asks for its right, which an administrator gives to that one program', () => {
        // Given - the browser, and the plugin that lets it make its sandbox
        const script = read('browser-sandbox/scripts/install.sh');
        const folder = /^root=(?<name>browser-shell)-\d+-[\da-f]{8}$/mu.exec(
            read('browser-shell/scripts/install.sh'),
        )?.groups?.name;

        // Then - it is a step of the administrator, for the program that the browser installs
        expect(read('browser-shell.yaml')).toContain("- '@spwn/browser-sandbox'");
        expect(read('browser-sandbox.yaml')).toContain('sudo: true');
        expect(script.match(/^profile \S+ .*$/gmu)).toStrictEqual([
            `profile spwn-browser-shell $home/.local/share/${String(folder)}-[0-9]*/chrome-linux/headless_shell flags=(unconfined) {`,
        ]);

        // Then - the limit of the machine is read, never written
        expect(script).not.toMatch(/sysctl|> *"?\$limit/u);
    });
});
