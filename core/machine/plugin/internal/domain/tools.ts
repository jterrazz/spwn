import type { Install } from '../../../../plugin/manifest.ts';
import { fetchedSafely, quoted } from './written.ts';

// invariant: mise is asked for one tool alone: a name of its registry (`node`, `go`), or one of a backend it names by a
// closed word before a `:` (`aqua:BurntSushi/ripgrep`, `npm:@scope/pkg`, `go:github.com/owner/repo/cmd/tool`), each
// part from a letter or a digit, joined by `/`. Never an option, a version (`@22`: a file pins one with `via` and
// `version`), a path, an address, a local folder (`path:`, `ref:`) or a space: mise reads each of them as more than one
// tool of its registry.
const backends = ['aqua', 'cargo', 'core', 'github', 'go', 'npm', 'pipx', 'ubi'];
const segment = '[A-Za-z0-9][A-Za-z0-9._-]*';
const tool = new RegExp(
    `^(?:(?:${backends.join('|')}):)?(?:@${segment}/)?${segment}(?:/${segment})*$`,
    'u',
);

export function tooled(name: string): boolean {
    return tool.test(name) && !name.split('/').includes('..');
}

// invariant: a version a file pins an item to is a plain version: letters, digits and `._+-`, from a letter or a digit
// (`22`, `1.27.3`, `3.13.0rc1`); never a prefix a manager reads as more (`ref:`, `path:`, `prefix:`), a path or a space.
// A manager of exact versions further asks a version from a digit (`aliased`): `lts` is plain, and still refused there.
const plainVersion = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u;

export function plain(version: string): boolean {
    return plainVersion.test(version);
}

// value: whether a version is an alias (`lts`, `latest`) to a manager of exact versions, not a version from a digit.
export function aliased(version: string): boolean {
    return !/^\d/u.test(version);
}

// value: whether a name asked of mise is one tool, alone or with the plain version a file pins it to.
export function misesName(name: string): boolean {
    const at = name.lastIndexOf('@');
    return at > 0 && !name.slice(at).includes('/')
        ? tooled(name.slice(0, at)) && plain(name.slice(at + 1))
        : tooled(name);
}

// value: a SHA-256 sum as an installer package is pinned by: 64 lower-case hexadecimal digits.
const sum = /^[0-9a-f]{64}$/u;

// invariant: one sentence for each way of an app's `install:` that names more than mise's one tool, or an installer
// package fetched otherwise than over plain https, or pinned by no SHA-256 sum.
export function installSaid(from: Install): readonly string[] {
    const { mise, pkg } = from;
    const said: string[] = [];
    if (mise !== undefined && !tooled(mise)) {
        said.push(
            `its app asks mise for ${quoted(mise)}, which is no name of one tool: a tool is named by its registry's name or by \`backend:name\` for a backend of ${backends.join(', ')}, each part from a letter or a digit, never an option, a version, a path, an address or a space`,
        );
    }
    if (pkg !== undefined && !fetchedSafely(pkg.url)) {
        said.push(
            `its installer package is fetched from ${quoted(pkg.url)}, which is no plain address of https: a package is fetched over https alone, with no space, no control letter and no user or password before its host`,
        );
    }
    if (pkg !== undefined && !sum.test(pkg.sha256)) {
        said.push(
            `its installer package is pinned by ${quoted(pkg.sha256)}, which is no SHA-256 sum: a sum is 64 lower-case hexadecimal digits`,
        );
    }
    return said;
}
