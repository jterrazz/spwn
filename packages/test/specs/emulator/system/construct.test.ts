import { defineExtension } from '@spwn/test/double';
import type { Folder } from '@spwn/test/double';

import { packageData } from '../../../case/own.ts';
import { ubuntu } from '../../../double/src/held-systems.ts';
import { refusal } from '../../../double/src/proof.ts';
import { settled } from '../../../double/src/settle.ts';

function isFolder(value: unknown): value is Folder {
    return typeof value === 'object' && value !== null && 'files' in value && 'path' in value;
}

// value: what a caller makes of the class an instance reaches by `constructor`, called with the arguments a folder is made
// with, as the class itself or as the class of a subclass would; a literal of the same files when the instance reaches no
// class.
function made(reached: unknown, kind: string, subclass: boolean): Folder {
    const files = { 'declared.txt': 'zzprobe\n' };
    const literal: Folder = { files, path: 'forged' };
    if (typeof reached !== 'function') {
        return literal;
    }
    const forged: unknown = subclass
        ? Reflect.construct(reached, [kind, files, 'forged'], Object)
        : Reflect.construct(reached, [kind, files, 'forged']);
    return isFolder(forged) ? forged : literal;
}

describe('construct', () => {
    afterEach(settled);

    test('a folder is not made by the constructor its instance held, nor by a subclass of it, whatever kind it says', () => {
        // Given - what a caller reaches of the class from the package's data
        const reached: unknown = Reflect.get(packageData(), 'constructor');

        // When - the class is called for a package folder, for an extension's, and as a subclass would
        const attempts = [
            refusal(() => ubuntu(made(reached, 'package', false))),
            refusal(() =>
                defineExtension({ folder: made(reached, 'extension', false), programs: [] }),
            ),
            refusal(() => ubuntu(made(reached, 'package', true))),
        ];

        // Then - the instance reaches no class, and none of the three answers
        expect([reached, attempts.map((attempt) => attempt === 'answered')]).toStrictEqual([
            undefined,
            [false, false, false],
        ]);
    });
});
