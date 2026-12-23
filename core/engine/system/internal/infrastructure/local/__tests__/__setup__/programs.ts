import { createHash } from 'node:crypto';
import {
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// value: the system the door of this host is built for, the door and the sum its build wrote.
export const system = process.platform === 'darwin' ? 'darwin-arm64' : 'linux-arm64';
export const built = fileURLToPath(
    new URL(`../../../../../../../../.artifacts/door/${system}`, import.meta.url),
);

export function sha(given: Uint8Array): string {
    return createHash('sha256').update(given).digest('hex');
}

// value: the door with one of its names changed by one letter: a file of the same size and owner, other bytes.
export function changed(bytes: Uint8Array): Buffer {
    const copy = Buffer.from(bytes);
    copy.write('X', Math.max(copy.indexOf('peercred') + 'peercre'.length, 0));
    return copy;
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
        const build = Bun.spawnSync([
            process.execPath,
            'build',
            '--compile',
            `--metafile=${program}.json`,
            `--outfile=${program}`,
            entry,
        ]);
        return { built: build.exitCode, program };
    }

    // invariant: the loader and the program are copied into a tree of their own, beside this door and the sum given, and
    // compiled there into `other`: a program whose embedded sum is another door's than its own.
    another(sum: string): null | number {
        const local = 'core/engine/system/internal/infrastructure/local';
        for (const file of [
            'answered.ts',
            'clock.ts',
            'door.ts',
            'digest.ts',
            'enclave.ts',
            'filed.ts',
            'holding.ts',
            'kernel.ts',
            'keychain.ts',
            'listened.ts',
            'placed.ts',
            'promised.ts',
            'sockets.ts',
            'spawned.ts',
            'standard.ts',
            'written.ts',
            '../../../contract/connection.ts',
            '../../../contract/enclave.ts',
            '../../../contract/kernel.ts',
            '__tests__/__fixtures__/program.ts',
        ]) {
            mkdirSync(join(this.at('tree'), local, file, '..'), { recursive: true });
            copyFileSync(
                fileURLToPath(new URL(`../../${file}`, import.meta.url)),
                this.at(`tree/${local}/${file}`),
            );
        }
        mkdirSync(this.at('tree/.artifacts/door'), { recursive: true });
        copyFileSync(`${built}.door`, this.at(`tree/.artifacts/door/${system}.door`));
        writeFileSync(this.at(`tree/.artifacts/door/${system}.door.sha256`), `${sum}\n`);
        return Bun.spawnSync([
            process.execPath,
            'build',
            '--compile',
            `--outfile=${this.at('other')}`,
            this.at(`tree/${local}/__tests__/__fixtures__/program.ts`),
        ]).exitCode;
    }

    ran(program: string): readonly [string, string, null | number] {
        const run = Bun.spawnSync([program, this.at('held'), this.at('state')], {
            env: { TMPDIR: this.at('temporary') },
        });
        return [run.stdout.toString(), run.stderr.toString(), run.exitCode];
    }
}

export function doors(metafile: string): readonly string[] {
    const meta: unknown = JSON.parse(readFileSync(metafile, 'utf8'));
    const inputs: unknown =
        typeof meta === 'object' && meta !== null ? Reflect.get(meta, 'inputs') : undefined;
    return Object.keys(typeof inputs === 'object' && inputs !== null ? inputs : {})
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
