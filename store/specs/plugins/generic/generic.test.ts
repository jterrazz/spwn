import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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

// value: the generic tools a Linux machine installs in the home from a release of their own makers, each fetched over
// https from exactly this release and checked by its sha256 before anything is written, so the bytes the owner
// consents to are the plugin's own (plan amendments 197 and 205).
const fromRelease: ReadonlyMap<string, string> = new Map([
    ['mise', 'https://github.com/jdx/mise/releases/download/v2026.12.5/'],
    ['uv', 'https://github.com/astral-sh/uv/releases/download/0.13.13/'],
]);

// value: the generic tools a Mac installs in the home from a release of their own makers, for Apple's arm64, each
// fetched from exactly this release, its build for a Mac on arm64 named, and checked by its sha256 (plan amendment
// 210).
const onAMac: ReadonlyMap<string, string> = new Map([
    ['mise', 'https://github.com/jdx/mise/releases/download/v2026.12.5/'],
    ['rustup', 'https://static.rust-lang.org/rustup/archive/1.29.3/'],
]);
const macTargets: ReadonlyMap<string, string> = new Map([
    ['mise', 'Darwin-arm64) target=macos-arm64;'],
    ['rustup', 'Darwin-arm64) target=aarch64-apple-darwin;'],
]);

// value: whether a macOS method's body names its release, its build for arm64, the sum it checks and how it sums.
function judged(name: string, run: string): readonly boolean[] {
    return [
        run.includes(onAMac.get(name) ?? ' '),
        run.includes(macTargets.get(name) ?? ' '),
        run.includes('shasum -a 256'),
        /want=[0-9a-f]{64}\b/u.test(run),
    ];
}

// value: what the spec reads of a method of a plugin: its system, its needs and its way.
type Method = {
    readonly apt?: readonly string[];
    readonly family?: string;
    readonly os?: string;
    readonly needs?: readonly string[];
    readonly script?: { readonly run?: string; readonly url?: string };
};

// value: what the spec reads of a plugin: its kind, whether it is plumbing, and the methods of its app.
type Read = {
    readonly app?: { readonly methods: readonly Method[] };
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

        // When - each is held to one Debian method by apt, as root, of its packages
        const said = read.map(([name, { manifest, refusals }]) => [
            name,
            refusals,
            manifest?.internal ?? false,
            manifest?.app?.methods
                .filter((method) => method.os === undefined)
                .map((method) => [method.family, method.needs, method.apt]),
        ]);

        // Then - none is refused, none is plumbing, and each names its packages alone
        expect(said).toStrictEqual(
            [...fromApt].map(([name, packages]) => [
                name,
                [],
                false,
                [['debian', ['sudo'], packages]],
            ]),
        );
    });

    // invariant: each generic tool that installs in the home is a plugin of the store whose one Linux method installs
    // its maker's release archive, written in the method and fetched from that exact release, never a script its maker
    // serves at an address and may change any day, never as root (plan amendment 205, PIN-INSTALLERS).
    test('every generic tool installed in the home installs a release of its maker written in its method, never as root', () => {
        // Given - each generic tool a release installs, read from the store
        const read = [...fromRelease.keys()].map((name) => [name, readOf(name)] as const);

        // When - each one's methods for Linux are read
        const said = read.map(([name, { manifest, refusals }]) => {
            const methods = (manifest?.app?.methods ?? []).filter(
                (method) => method.os === undefined,
            );
            const [first] = methods;
            const script = first?.script ?? {};
            return [
                name,
                refusals,
                methods.length,
                first?.family,
                first?.needs ?? [],
                script.url,
                (script.run ?? '').includes(fromRelease.get(name) ?? ' '),
            ];
        });

        // Then - none is refused, and each has one Linux method, its release written in it, run as the user
        expect(said).toStrictEqual(
            [...fromRelease.keys()].map((name) => [name, [], 1, 'linux', [], undefined, true]),
        );
    });

    // invariant: the generic tools a Mac's gates need in the home, mise and rustup, each install on macOS its maker's
    // release for Apple's arm64 alone, written in the method, fetched from that exact release and checked by its sha256
    // before anything is written, never as root (plan amendment 210: the build Mac's gate toolchain).
    test('every generic tool a Mac installs in the home installs a release of its maker for arm64 written in its method, checked by its sum, never as root', () => {
        // Given - mise and rustup, read from the store
        const read = [...onAMac.keys()].map((name) => [name, readOf(name)] as const);

        // When - each one's macOS method is read
        const said = read.map(([name, { manifest, refusals }]) => {
            const methods = (manifest?.app?.methods ?? []).filter(
                (method) => method.os === 'macos',
            );
            const [method] = methods;
            return [
                name,
                refusals,
                methods.length,
                method?.needs ?? [],
                method?.script?.url,
                ...judged(name, method?.script?.run ?? ''),
            ];
        });

        // Then - one macOS method each, its release, its build for arm64 and its sum written in it, run as the user
        expect(said).toStrictEqual(
            [...onAMac.keys()].map((name) => [name, [], 1, [], undefined, true, true, true, true]),
        );
    });
});
