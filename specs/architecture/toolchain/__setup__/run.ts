import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';

import { fieldOf, manifestOf, textOf } from '../../__setup__/fields.ts';
import { foldersOf, unitsOf, unlisted, unread, untyped } from './unread.ts';
import type { Unit } from './unread.ts';

const root = resolve(import.meta.dir, '../../../..');

// invariant: the programs asked are the toolchain's own copies, found from it as it finds them, with what pnpm gave
// invariant: those copies: another one could read what the toolchain's does not.
const toolchain = realpathSync(join(root, 'node_modules/@jterrazz/typescript'));
const cruiser = join(toolchain, '../../dependency-cruiser/bin/dependency-cruiser.mjs');
const native = createRequire(join(toolchain, 'package.json')).resolve(
    '@typescript/native/package.json',
);
const built = `@typescript/typescript-${process.platform}-${process.arch}/package.json`;
const compiler = join(dirname(createRequire(native).resolve(built)), 'lib/tsc');

type Ran = { readonly code: number; readonly text: string };

async function ran(argv: readonly string[], cwd = root): Promise<Ran> {
    const child = Bun.spawn([...argv], { cwd, stderr: 'pipe' });
    const [text, errors] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
    ]);
    const code = await child.exited;
    return { code, text: code === 0 ? text : `${text}${errors}`.trim() };
}

async function said(argv: readonly string[], cwd = root): Promise<string> {
    const { code, text } = await ran(argv, cwd);
    if (code !== 0) {
        throw new Error(`${argv.join(' ')} failed in ${cwd}: ${text}`);
    }
    return text;
}

async function cruised(unit: Unit): Promise<string | undefined> {
    const options = ['--no-config', '--ts-pre-compilation-deps', '--do-not-follow', 'node_modules'];
    const argv = ['node', cruiser, ...options, '--output-type', 'json', ...foldersOf(unit)];
    const report = await said(argv, join(root, unit.name));
    const modules = fieldOf(manifestOf(report), 'modules');
    const read = Array.isArray(modules) ? modules.map((one) => textOf(fieldOf(one, 'source'))) : [];
    return unread(unit, read);
}

async function layers(tracked: readonly string[]): Promise<readonly string[]> {
    const units = unitsOf(tracked);
    const read = await Promise.all(units.map(cruised));
    const lines = read.filter((line) => line !== undefined);
    if (units.length === 0) {
        return ['no unit was found: the layer check reads nothing'];
    }
    const cause =
        'It reads TypeScript with the copy `pnpm-workspace.yaml` pins for dependency-cruiser.';
    return lines.length === 0 ? [] : [...lines, cause];
}

// value: what the compiler says of the programs its own pass leaves out, and the sources in no program at all.
async function types(tracked: readonly string[]): Promise<readonly string[]> {
    const configs = tracked.filter((path) => /^(?!__drafts__).*tsconfig[^/]*\.json$/u.test(path));
    const apart = configs.filter((path) => !path.endsWith('tsconfig.json'));
    const checked = await Promise.all(
        apart.map(async (path) => await ran([compiler, '--noEmit', '-p', path])),
    );
    const listed = await Promise.all(
        configs.map(async (path) => {
            const { code, text } = await ran([compiler, '--listFilesOnly', '-p', path]);
            return { code, path, text };
        }),
    );
    const failed = listed.filter(({ code }) => code !== 0);
    const typed = listed
        .filter(({ code }) => code === 0)
        .flatMap(({ text }) => text.split('\n'))
        .map((path) => relative(root, path));
    return [
        ...failed.map(({ path, text }) => unlisted(path, text)),
        ...checked
            .filter(({ code, text }) => code !== 0 && !text.includes('TS18003'))
            .map(({ text }) => text),
        ...untyped(tracked, typed),
    ];
}

// invariant: the toolchain reads the tree with gitleaks where it finds it, and with a few patterns of its own where it
// invariant: does not, without a word. A run of CI owes the whole; a person's computer is told what it did not read.
function owed(line: string): readonly string[] {
    if (process.env.CI === 'true') {
        return [line];
    }
    process.stdout.write(`${line}\n`);
    return [];
}

// value: the commits read are those `origin/main` does not hold, as this clone last fetched it.
async function secrets(): Promise<readonly string[]> {
    if (Bun.which('gitleaks') === null) {
        return owed('gitleaks is not installed: only a few patterns were read for secrets.');
    }
    const base = await ran(['git', 'rev-parse', '--verify', 'origin/main']);
    if (base.code !== 0) {
        return owed('origin/main is not here: no commit was read for secrets.');
    }
    const options = ['--no-banner', '--redact', '--verbose', '--log-opts=origin/main..HEAD'];
    const { code, text } = await ran(['gitleaks', 'git', ...options]);
    const from = base.text.trim().slice(0, 10);
    const range = `The commits read for secrets are origin/main..HEAD, origin/main being ${from} here.`;
    return code === 0 ? [] : [text, `${range} An old one brings in commits already public.`];
}

const listed = await said(['git', 'ls-files', '-zco', '--exclude-standard']);
const tracked = listed.split('\0').filter((path) => existsSync(join(root, path)));
const found = await Promise.all([layers(tracked), types(tracked), secrets()]);
const lines = found.flat();
if (lines.length > 0) {
    process.stderr.write(`${lines.join('\n')}\n`);
    process.exitCode = 1;
}
