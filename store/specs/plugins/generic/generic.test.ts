import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { installer } from '../__setup__/installer.ts';

// value: the folder of the store's plugins.
const folder = join(import.meta.dirname, '../../../plugins');

// value: the generic tools of a Linux bench, each the store's because nothing in it is one person's, with the packages
// it asks of apt on Debian (plan amendment 187: generic tools go to `@spwn`, the owner's pins stay in his fleet).
const fromApt: ReadonlyMap<string, readonly string[]> = new Map([
    ['bat', ['bat']],
    ['build-essential', ['build-essential']],
    ['docker', ['docker.io']],
    ['eza', ['eza']],
    ['fd', ['fd-find']],
    ['gh', ['gh']],
    ['hyperfine', ['hyperfine']],
    ['jq', ['jq']],
    ['ripgrep', ['ripgrep']],
    ['rustup', ['rustup']],
    ['tmux', ['tmux']],
    ['zstd', ['zstd']],
]);

// value: the generic tools a Linux machine installs in the home by the script of their own makers, each fetched from
// the address its maker serves it at (DECISIONS of 2026-12-14, "answers to the 12 questions", ruling 1).
const onLinux: ReadonlyMap<string, string> = new Map([
    ['mise', 'https://mise.run'],
    ['uv', 'https://astral.sh/uv/install.sh'],
]);

// value: the generic tools a Mac's gates need in the home, each installed by the script of its own maker, from the
// address its maker serves it at (plan amendment 210: the build Mac's gate toolchain).
const onAMac: ReadonlyMap<string, string> = new Map([
    ['mise', 'https://mise.run'],
    ['rustup', 'https://sh.rustup.rs'],
]);

// value: whether a method is the script of its maker: fetched from that address, or written to fetch it.
function makers(name: string, method: Scripted | undefined, address: string): boolean {
    return method?.url === address || installer(name, method).includes(`${address} `);
}

// value: what the spec reads of a method of a plugin: its system, whether it runs as root and its way.
type Scripted = {
    readonly family?: string;
    readonly os?: string;
    readonly sudo?: boolean;
    readonly from?: string;
    readonly run?: string;
    readonly url?: string;
};

// value: what the spec reads of a plugin: its kind, whether it is plumbing, and the methods of its app.
type Read = {
    readonly app?: {
        readonly install?: {
            readonly apt?: readonly string[];
            readonly script?: readonly Scripted[];
        };
    };
    readonly internal?: boolean;
    readonly kind?: string;
};

// value: a plugin of the store as the spec reads it, and what is wrong with it before its methods are judged.
type Found = { readonly manifest: Read | undefined; readonly refusals: readonly string[] };

// invariant: a document of keys is read as a plugin's, whose keys the spec then holds to what it expects.
function isRead(value: unknown): value is Read {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: a plugin of the store read as its document.
function readOf(name: string): Found {
    const file = join(folder, `${name}.yaml`);
    if (!existsSync(file)) {
        return { manifest: undefined, refusals: [`${name}.yaml is no plugin of the store`] };
    }
    const parsed: unknown = Bun.YAML.parse(readFileSync(file, 'utf8'));
    if (!isRead(parsed)) {
        return { manifest: undefined, refusals: [`${name}.yaml holds no map of keys`] };
    }
    const manifest = parsed;
    return {
        manifest,
        refusals: manifest.kind === 'plugin' ? [] : [`${name}.yaml says no \`kind: plugin\``],
    };
}

describe('generic', () => {
    // invariant: each generic tool of a Linux bench is a plugin of the store that anyone picks, installed on Debian by
    // apt as root and naming exactly its packages, so a fleet names `@spwn/<tool>` and never writes its own copy (MF-6,
    // plan amendment 187).
    test('every generic tool installed by apt is a plugin of the store, installed on Debian by its packages as root', () => {
        // Given - each generic tool apt installs, read from the store
        const read = [...fromApt.keys()].map((name) => [name, readOf(name)] as const);

        // When - each is held to its packages by apt, which installs as root
        const said = read.map(([name, { manifest, refusals }]) => [
            name,
            refusals,
            manifest?.internal ?? false,
            manifest?.app?.install?.apt,
        ]);

        // Then - none is refused, none is plumbing, and each names its packages alone
        expect(said).toStrictEqual(
            [...fromApt].map(([name, packages]) => [name, [], false, packages]),
        );
    });

    // invariant: each generic tool that installs in the home is a plugin of the store whose one method for Linux is
    // the script of its maker, from the address its maker serves it at, never as root.
    test("every generic tool installed in the home on Linux is installed by its maker's script, never as root", () => {
        // Given - each generic tool a script installs, read from the store
        const read = [...onLinux.keys()].map((name) => [name, readOf(name)] as const);

        // When - each one's methods for Linux are read
        const said = read.map(([name, { manifest, refusals }]) => {
            const methods = (manifest?.app?.install?.script ?? []).filter(
                (method) => method.os === undefined,
            );
            const [first] = methods;
            return [
                name,
                refusals,
                methods.length,
                first?.sudo ?? false,
                makers(name, first, onLinux.get(name) ?? ' '),
            ];
        });

        // Then - none is refused, and each has one Linux method, its maker's script, run as the user
        expect(said).toStrictEqual([...onLinux.keys()].map((name) => [name, [], 1, false, true]));
    });

    // invariant: the generic tools a Mac's gates need in the home, mise and rustup, each install on macOS by the
    // script of its maker, never as root (plan amendment 210: the build Mac's gate toolchain).
    test("every generic tool a Mac installs in the home is installed by its maker's script, never as root", () => {
        // Given - mise and rustup, read from the store
        const read = [...onAMac.keys()].map((name) => [name, readOf(name)] as const);

        // When - each one's method for macOS is read
        const said = read.map(([name, { manifest, refusals }]) => {
            const methods = (manifest?.app?.install?.script ?? []).filter(
                (method) =>
                    method.os === 'macos' ||
                    (method.os === undefined && method.family === undefined),
            );
            const [first] = methods;
            return [
                name,
                refusals,
                methods.length,
                first?.sudo ?? false,
                makers(name, first, onAMac.get(name) ?? ' '),
            ];
        });

        // Then - one macOS method each, its maker's script, run as the user
        expect(said).toStrictEqual([...onAMac.keys()].map((name) => [name, [], 1, false, true]));
    });
});
