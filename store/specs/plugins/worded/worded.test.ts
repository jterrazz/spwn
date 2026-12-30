import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parsed, root } from './__setup__/released.ts';
import { onlyReworded, sumsOf } from './__setup__/sums.ts';

const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const shipped = parsed(read('store/specs/plugins/worded/shipped.json'));

// value: the files the last release shipped, each with its two sums.
const files = (Array.isArray(shipped.files) ? shipped.files : [])
    .map((line) => String(line).split(' '))
    .map(([file = '', does = '', path = '']) => ({ path, sums: `${file} ${does}` }));
const kept = files.filter(({ path }) => existsSync(join(root, path)));

// value: each file the last release shipped that the store no longer has, and what becomes of a machine that installed
// from it. It is written by the change that renames or removes the file, and emptied by the next release.
const gone: Readonly<Record<string, string>> = {
    'store/machines/machinefiles/customer-support.yaml':
        'Existing machines keep their local Machinefile. Pick another job when creating a new machine.',
    'store/machines/machinefiles/customer-support/job.yaml':
        'Existing machines keep their local files. The Library no longer offers the job.',
    'store/machines/plugins/support-sample.yaml':
        'Remove this plugin from a custom Machinefile before planning it again.',
    'store/machines/plugins/support-sample/run.sh':
        'Existing machines keep their installed sample and any work saved with it.',
    'store/machines/plugins/support-skills.yaml':
        'Existing machines keep their installed files. Remove this plugin from a custom Machinefile before planning it again.',
};

// invariant: a machine records the sum of each whole file a plugin takes from the store, its install script too, so one
// new word makes it refuse its night and install the plugin again. A file a release shipped waits for a change of what
// it does before its words change. The release is read from the sums recorded of it, never from git: a checkout may hold
// no history, and an old tag of the same name.
describe('worded', () => {
    test('no file of the store that the last release shipped changes by its words alone', () => {
        // Given - the files of that release the store still has
        // Then - each is as it was shipped, or does something else
        const reworded = kept.filter(({ path, sums }) => onlyReworded(sums, path, read(path)));
        expect(kept.length).toBeGreaterThan(80);
        expect(reworded.map(({ path }) => path)).toStrictEqual([]);
    });

    test('a file the last release shipped that the store no longer has is said, and no other', () => {
        // Given - the files of that release the store lost
        const lost = files.filter((one) => !kept.includes(one)).map(({ path }) => path);

        // Then - the list of what becomes of their machines names those
        expect(Object.keys(gone).toSorted()).toStrictEqual(lost.toSorted());
    });

    test('the sums are those of the version the command line says', () => {
        // Given - what to run at a release, once its version is committed
        const renew = 'pnpm --filter @spwn/store record <commit of the release>';

        const { version } = parsed(read('apps/cli/package.json'));

        // Then - a new version has its sums recorded
        expect({ renew, version: shipped.version }).toStrictEqual({ renew, version });
    });

    test.each([
        ['a new sentence', (file: string) => file.replace('Before.', 'After.'), true],
        ['a new sentence of a skill', (file: string) => file.replace('B.', 'C.'), true],
        ['a comment', (file: string) => `# why\n${file}`, true],
        ['a new pin', (file: string) => file.replace('c1', 'c2'), false],
        ['nothing', (file: string) => file, false],
    ])('a file changed by %s is told apart', (_, change, alone) => {
        // Given - a file as it was shipped
        const file = "summary: 'Before.'\nskills:\n    - { name: a, summary: 'B.', ref: c1 }\n";

        // Then - it is said changed by its words alone, or not
        expect(onlyReworded(sumsOf('a.yaml', file), 'a.yaml', change(file))).toBe(alone);
    });

    test.each([
        ['a new comment', (file: string) => file.replace('# why', '# because'), true],
        ['a comment and a blank line more', (file: string) => `${file}\n    # done\n`, true],
        ['a new command', (file: string) => file.replace('chmod 700', 'chmod 755'), false],
        [
            'spaces at the ends of its lines',
            (file: string) => file.replace('set -eu\n    cat', '  set -eu  \ncat'),
            true,
        ],
        ['a space of what it writes', (file: string) => file.replace('# told', ' # told'), false],
        ['another shell', (file: string) => file.replace('#!/bin/sh', '#!/bin/bash'), false],
        ['a line of what it writes', (file: string) => file.replace('# told', '# said'), false],
        ['nothing', (file: string) => file, false],
    ])('a script changed by %s is told apart', (_, change, alone) => {
        // Given - a script as it was shipped, which writes a file that holds a line like a comment
        const file =
            "#!/bin/sh\n# why\nset -eu\n    cat > it <<'END'\n# told\nEND\n# why\nchmod 700 it\n";

        // Then - it is said changed by its words alone, or not
        expect(onlyReworded(sumsOf('install.sh', file), 'install.sh', change(file))).toBe(alone);
    });

    test.each([
        ['a shift', 'echo "$((1<<N))"'],
        ['a sentence', 'echo "a <<EOF"'],
        ['a comment at its end', 'true # as <<EOF'],
        ['a word this reader does not know', 'cat <<E-F\nE-F'],
        ['a text that never ends', 'cat <<EOF'],
        ['two texts', 'cat <<A - <<B\nA\nB'],
        ['a sentence before a text of the same word', 'echo "a" <<EOF\ncat <<EOF\nEOF'],
    ])('a comment changed after %s is still words alone', (_, line) => {
        // Given - a script whose one line looks like the start of a text it hands on
        const file = `#!/bin/sh\n${line}\n# why\nchmod 700 it\n`;
        const sums = sumsOf('install.sh', file);

        // Then - its comment is read as one, and its command as one
        const change = (from: string, to: string): boolean =>
            onlyReworded(sums, 'install.sh', file.replace(from, to));
        expect([change('# why', '# because'), change('700', '755')]).toStrictEqual([true, false]);
    });
});
