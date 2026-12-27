import { existsSync, globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// invariant: `ran.ts` ends in 0 only when the reports of a run, of one job or of all its parts, say that every story
// invariant: file of the desktop ran a test, that each recorded reference was measured in its own browser and width,
// invariant: and that no test was left out or red. What is on the disk is the list, so a file no part was given, a
// invariant: part whose report is missing and a filter left behind are each named.
const DESKTOP = new URL('../../../', import.meta.url);
const REPORTS = new URL('../../.artifacts/desktop/stories/', DESKTOP);

type Told = { readonly file: string; readonly name: string; readonly status: string };

function listed(value: unknown, key: string): readonly unknown[] {
    const held: unknown =
        typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
    return Array.isArray(held) ? held : [];
}

function word(value: unknown, key: string): string {
    const held: unknown =
        typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
    return typeof held === 'string' ? held : '';
}

// value: every test a report tells of, by the path of its file from the desktop's folder.
function toldBy(report: string): readonly Told[] {
    const read: unknown = JSON.parse(readFileSync(new URL(report, REPORTS), 'utf8'));
    return listed(read, 'testResults').flatMap((file) =>
        listed(file, 'assertionResults').map((test) => ({
            file: word(file, 'name').replace(/^.*\/apps\/desktop\//u, ''),
            name: word(test, 'title'),
            status: word(test, 'status'),
        })),
    );
}

function onDisk(pattern: string): readonly string[] {
    return globSync(pattern, { cwd: fileURLToPath(DESKTOP) }).toSorted();
}

const reports = existsSync(REPORTS)
    ? globSync('*.json', { cwd: fileURLToPath(REPORTS) }).toSorted()
    : [];
const told = reports.flatMap(toldBy);
const passed = told.filter(({ status }) => status === 'passed');
const files = onDisk('specs/website/**/*.spec.ts');
const references = onDisk('specs/website/window/reference/*/*.json').map((path) => {
    const [lot = '', name = ''] = path.split('/').slice(-2);
    return `${lot} ${name.replace('.json', '').replaceAll('.', ' ')} is drawn where the demo draws it`;
});
const measured = new Set(passed.map(({ name }) => name));
const unrun = files.filter((file) => !passed.some((one) => one.file === file));
const unmeasured = references.filter((name) => !measured.has(name));
const missing = [
    ...unrun.map((file) => `ran no test: ${file}`),
    ...unmeasured.map((name) => `not measured: ${name}`),
    ...told
        .filter(({ status }) => status !== 'passed')
        .map(({ file, name, status }) => `${status}: ${file}: ${name}`),
];
const of = (all: readonly string[], left: readonly string[]): string =>
    `${String(all.length - left.length)} of ${String(all.length)}`;
process.stdout.write(
    `${String(passed.length)} stories passed, ${of(files, unrun)} files ran, ${of(references, unmeasured)} references measured, from ${String(reports.length)} report(s)\n`,
);
if (missing.length > 0 || files.length === 0 || references.length === 0) {
    process.stderr.write(`${missing.join('\n')}\nThe stories did not all run and pass.\n`);
    process.exitCode = 1;
}
