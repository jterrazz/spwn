import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { kinds } from '../../../__tests__/documenttest/decode.ts';

// value: the union each closed list of a document is in the kernel, and where the kernel's page is written.
const marks = new Set(['Block', 'Button', 'Cell', 'Control', 'Part', 'Preview', 'Reading']);
const kernelPage = fileURLToPath(new URL('../../../../kernel/page', import.meta.url));

// value: the members of every union of the kernel's page that is a closed list of a document, read from its source.
function declared(): readonly string[] {
    const sources = readdirSync(kernelPage)
        .filter((name) => name.endsWith('.ts'))
        .map((name) => readFileSync(join(kernelPage, name), 'utf8'))
        .join('\n');
    return [...sources.matchAll(/export type (?<name>\w+) =(?<body>[^;{]+);/gu)]
        .filter((one) => marks.has(one.groups?.name ?? ''))
        .flatMap((one) => (one.groups?.body ?? '').split('|').map((member) => member.trim()))
        .filter((member) => member !== '')
        .toSorted();
}

describe('kinds', () => {
    test('testTheKitReadsEveryKindTheKernelDeclares', () => {
        // Given - every kind the kernel declares in a closed list of a document, read from its source
        const kernel = declared();

        // When - the kit says the kinds it reads
        const read = kinds();

        // Then - it reads every one, and no other
        expect(kernel.length).toBeGreaterThan(0);
        expect(read).toStrictEqual(kernel);
    });
});
