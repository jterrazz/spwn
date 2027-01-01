import { describe, expect, test } from 'vitest';

import { documents } from '../../../../../composition/documents.ts';
import { parseDraft, restoreDrafts, sized } from '../drafts.ts';

const valid = { kind: 'machinefile', image: 'linux', size: { cpus: 2, memory: '4G', disk: '32G' } };

describe('drafts', () => {
    test.each([
        null,
        {},
        { ...valid, size: { unknown: 4 } },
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

    test.each([
        { cpus: 0 },
        { cpus: -2 },
        { memory: '0M' },
        { memory: '01G' },
        { memory: '8X' },
        { memory: '1000000M' },
        { disk: '512M' },
        { disk: '' },
    ])('a default can be read but cannot produce a capacity estimate (%j)', (override) => {
        // Given - the engine accepts this shape but creation would need an override
        const size = { ...valid.size, ...override };
        // When - the owner imports it as a draft
        const doc = parseDraft(JSON.stringify({ ...valid, size }), documents);
        // Then - keep the source values without inventing a usable device size
        expect(doc.size).toStrictEqual(size);
        expect(sized(doc)).toBe(false);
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
