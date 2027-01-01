import { describe, expect, test } from 'vitest';

import { documents } from '../../../../../composition/documents.ts';
import { parseDraft, restoreDrafts } from '../drafts.ts';

const valid = { kind: 'machinefile', image: 'linux', size: { cpus: 2, memory: '4G', disk: '32G' } };

describe('drafts', () => {
    test.each([
        null,
        {},
        { ...valid, size: null },
        { ...valid, packs: ['a', 'a'] },
        { ...valid, checks: { boot: 42 } },
    ])('invalid files cannot enter the editor (%j)', (doc) => {
        // Given - an untrusted file
        const source = JSON.stringify(doc);
        // When - the editor reads it
        const read = () => parseDraft(source, documents);
        // Then - validation fails before opening
        expect(read).toThrow(/Expected|Choose|Use|Checks/u);
    });

    test('one broken entry cannot hide the other saved drafts', () => {
        // Given - a valid Machinefile
        const good = { origin: 'blank', doc: valid };
        // When - the editor reads the source
        const result = restoreDrafts(
            JSON.stringify({ good, broken: { origin: 'blank', doc: {} } }),
            documents,
        );
        // Then - all valid fields survive
        expect(result).toStrictEqual({ good });
    });

    test('an imported Machinefile keeps additional engine fields', () => {
        // Given - a valid Machinefile
        const doc = { ...valid, extra: ['value'] };
        // When - the editor reads the source
        const result = parseDraft(JSON.stringify(doc), documents);
        // Then - all valid fields survive
        expect(result).toStrictEqual(doc);
    });
});
