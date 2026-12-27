import { createHash } from 'node:crypto';
import {
    copyFileSync,
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the system the door of this host is built for, the door and the sum its build wrote.
export const system = process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64';
const root = fileURLToPath(new URL('../../../../../../../../..', import.meta.url));
export const built = join(root, `.artifacts/door/${system}`);

export function sha(given: Uint8Array): string {
    return createHash('sha256').update(given).digest('hex');
}

// value: the door with one of its names changed by one letter: a file of the same size and owner, other bytes.
export function changed(bytes: Uint8Array): Buffer {
    const copy = Buffer.from(bytes);
    copy.write('X', Math.max(copy.indexOf('peercred') + 'peercre'.length, 0));
    return copy;
}

// invariant: a program compiled from its entry beside the metafile of its build; a build that fails is said, with why.
function bundled(entry: string, program: string): null | number {
    const build = Bun.spawnSync([
        process.execPath,
        'build',
        '--compile',
        `--metafile=${program}.json`,
        `--outfile=${program}`,
        entry,
    ]);
    if (build.exitCode !== 0) {
        throw new Error(`${basename(program)} was not built: ${build.stderr.toString()}`);
    }
    return build.exitCode;
}

// value: the files a build read, by the metafile it wrote.
function inputs(metafile: string): readonly string[] {
    const meta: unknown = JSON.parse(readFileSync(metafile, 'utf8'));
    const read: unknown =
        typeof meta === 'object' && meta !== null ? Reflect.get(meta, 'inputs') : undefined;
    return Object.keys(typeof read === 'object' && read !== null ? read : {});
}

// value: the folders a compiled program runs in: a folder of the test's own under the system's temporary one, holding
// `state`, a state folder of this user's alone, `temporary`, the program's own temporary folder, and `held`, a folder
// holding one link; a program compiled from a fixture beside the metafile of its build, and run in them.
export class Folders {
    root = '';

    at(name: string): string {
        return join(this.root, name);
    }

    ground(): string {
        const made = mkdtempSync(join(tmpdir(), 'door-load-'));
        this.root = realpathSync(made);
        mkdirSync(this.at('state'), { mode: 0o700 });
        mkdirSync(this.at('temporary'));
        mkdirSync(this.at('held'));
        symlinkSync('absent', this.at('held/link'));
        return this.at('state');
    }

    end(): void {
        rmSync(this.root, { force: true, recursive: true });
    }

    compiled(name: string): { readonly built: null | number; readonly program: string } {
        const program = this.at(name);
        const entry = fileURLToPath(new URL(`../__fixtures__/${name}.ts`, import.meta.url));
        return { built: bundled(entry, program), program };
    }

    // invariant: the program is copied into a tree of its own with every file its build read, beside this door and the
    // sum given, and compiled there into `other`: a program whose embedded sum is another door's than its own. The
    // loader's folder is copied whole, since a macro is run by the build and is not among the files it says it read.
    another(sum: string): null | number {
        const local = 'packages/core/engine/system/internal/infrastructure/local';
        const { program } = this.compiled('program');
        const read = inputs(`${program}.json`)
            .map((input) => relative(root, resolve(input)))
            .filter((file) => file.startsWith('packages/core/'));
        for (const each of [local, ...read]) {
            cpSync(join(root, each), this.at(`tree/${each}`), { recursive: true });
        }
        mkdirSync(this.at('tree/.artifacts/door'), { recursive: true });
        copyFileSync(`${built}.door`, this.at(`tree/.artifacts/door/${system}.door`));
        writeFileSync(this.at(`tree/.artifacts/door/${system}.door.sha256`), `${sum}\n`);
        return bundled(
            this.at(`tree/${local}/__tests__/__fixtures__/program.ts`),
            this.at('other'),
        );
    }

    ran(program: string): readonly [string, string, null | number] {
        const run = Bun.spawnSync([program, this.at('held'), this.at('state')], {
            env: { TMPDIR: this.at('temporary') },
        });
        return [run.stdout.toString(), run.stderr.toString(), run.exitCode];
    }
}

export function doors(metafile: string): readonly string[] {
    return inputs(metafile)
        .filter((input) => input.endsWith('.door'))
        .map((input) => basename(input));
}

export const listed = `${process.platform}: the folder holds link; the link is refused as a link\n`;

// invariant: the folders of a test are taken away when it ends, however it ended.
export function foldersOfTest(): Folders {
    const made = new Folders();
    afterEach(() => {
        made.end();
    });
    return made;
}
