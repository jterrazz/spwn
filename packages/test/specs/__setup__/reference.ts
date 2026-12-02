import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { reference, referenceFolder } from '../../double/src/reference.ts';
import type { Documented } from '../../double/src/reference.ts';
import { packageData } from '../../systems/own.ts';
import { bells } from '../emulator/extension/__fixtures__/bells/specs/__setup__/extension.ts';

// value: the root of the repository, which every page of the reference is written from.

const root = join(import.meta.dir, '..', '..', '..', '..');

// value: where the page of the bells fixture is written, beside its cases, which its folder's label does not say.

const bellsAt = 'packages/test/specs/emulator/extension/__fixtures__/bells/specs/programs';

// value: what the reference of the emulator is written from today: the package's data and the extensions whose cases
// the repository holds, the bells fixture being the one that shows an extension's page.

export function documented(): Documented {
    return { data: packageData(), declared: [], extensions: { [bellsAt]: bells } };
}

export function generated(): Readonly<Record<string, string>> {
    return reference(documented());
}

// value: every page of the reference as the repository holds it: each page `generated` names, undefined when it is not
// there, and every other file under the folder of the package's pages.

export function held(
    names: Iterable<string> = Object.keys(generated()),
): Record<string, string | undefined> {
    const found: Record<string, string | undefined> = {};
    for (const path of names) {
        try {
            found[path] = readFileSync(join(root, path), 'utf8');
        } catch {
            found[path] = undefined;
        }
    }
    const present = existsSync(join(root, referenceFolder))
        ? [...new Bun.Glob('**').scanSync({ cwd: join(root, referenceFolder) })]
        : [];
    for (const path of present) {
        const at = `${referenceFolder}/${path}`;
        found[at] ??= readFileSync(join(root, at), 'utf8');
    }
    return found;
}

// invariant: a page is stale when it differs from what the generator writes now, when the generator writes one the
// repository does not hold, or when the repository holds one that no case, program or slice makes.

export function stale(
    made: Readonly<Record<string, string>>,
    kept: Readonly<Record<string, string | undefined>>,
): string[] {
    return [
        ...Object.entries(made).flatMap(([path, text]) => {
            const found = kept[path];
            if (found === undefined) {
                return [`${path}: missing`];
            }
            return found === text ? [] : [`${path}: differs`];
        }),
        ...Object.keys(kept)
            .filter((path) => kept[path] !== undefined && !(path in made))
            .map((path) => `${path}: no case, program or slice makes it`),
    ].toSorted();
}

// invariant: writing the reference is writing what `generated` says and removing what nothing makes, so a second run
// changes nothing.

export function write(): number {
    const made = generated();
    for (const path of Object.keys(held())) {
        if (!(path in made)) {
            rmSync(join(root, path));
        }
    }
    for (const [path, text] of Object.entries(made)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
    }
    return Object.keys(made).length;
}
