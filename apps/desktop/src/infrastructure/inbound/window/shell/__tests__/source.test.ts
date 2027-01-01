import { describe, expect, test } from 'vitest';

import { documents } from '../../../../../composition/documents.ts';
import { parseDraft as read, restoreDrafts as restore, sized } from '../drafts.ts';
import type { Machinefile } from '../drafts.ts';
import { changeMethod, pluginName, toggleEntry } from '../selections.ts';
import { renderSource as render, sourceOf } from '../source.ts';

const parseDraft = (s: string) => read(s, documents);
const restoreDrafts = (s: string) => restore(s, documents);
const renderSource = (s: string, after: Machinefile) => render(s, after, documents);

const source = `# Keep these steps in order
kind: machinefile
extends: '@lab/base'
plugins:
  - { name: '@spwn/node', via: mise } # our runtime
  - '@spwn/qmd'
settings:
  timezone: "Europe/Paris" # keep me
`;

describe('source', () => {
    test('invalid bytes cannot become replacement characters when copying', async () => {
        // Given - a file with invalid UTF-8 bytes
        const bad = { size: 2, arrayBuffer: async () => new Uint8Array([0xc3, 0x28]).buffer };
        // When - the file is read
        const result = sourceOf(bad);
        // Then - it refuses the bytes instead of rewriting them
        await expect(result).rejects.toThrow(/encoded data|encoding|UTF-8/iu);
    });

    test('the editor and engine agree on the number in a document', () => {
        // Given - an existing file uses the notation the engine reads as octal
        const original = 'kind: machinefile\nsize: {cpus: 010, memory: 8G, disk: 40G}\n';
        // When - the editor reads the size
        const doc = parseDraft(original);
        // Then - it displays the same value and keeps the original notation
        expect(doc.size?.cpus).toBe(8);
        expect(renderSource(original, doc)).toBe(original);
    });

    test('one method edit keeps all other bytes including mixed quotes and line endings', () => {
        // Given - a local file whose last line is unterminated
        const original =
            '\uFEFF# Café 🌲\r\nkind: machinefile\r\nplugins:\r\n    - name: \'@spwn/node\'\r\n      via: "mise" # chosen here';
        // When - the owner chooses a different method
        const edited = renderSource(
            original,
            changeMethod(parseDraft(original), '@spwn/node', 'apt'),
        );
        // Then - the only edit is the new method
        expect(edited).toBe(original.replace('"mise"', '"apt"'));
    });

    test.each([
        ['null', null, false],
        ['{}', {}, false],
        ['{cpus: 4}', { cpus: 4 }, false],
        ['{memory: 8G}', { memory: '8G' }, false],
        ['{cpus: 4, memory: 8192M, disk: 1T}', { cpus: 4, memory: '8192M', disk: '1T' }, true],
    ] as const)('preserves the engine size %s exactly', (mapping, expected, canEstimate) => {
        // Given - the image is fixed, but defaults may come from a parent
        const original = `kind: machinefile\nimage: '@spwn/ubuntu-24.04'\nsize: ${mapping} # capacity\n`;
        // When - an imported draft is reopened from session storage
        const doc = parseDraft(original);
        const saved = restoreDrafts(
            JSON.stringify({ one: { origin: 'import', doc, source: original } }),
        );
        // Then - missing defaults are not filled and only complete sizes can be estimated
        expect(doc.size).toStrictEqual(expected);
        expect(saved.one?.doc).toStrictEqual(doc);
        expect(renderSource(original, doc)).toBe(original);
        expect(sized(doc)).toBe(canEstimate);
    });

    test('a partial file can be edited without adding an image or resources', () => {
        // Given - the parent owns the size
        const base = parseDraft(source);
        // When - the owner changes a single manager
        const saved = changeMethod(base, '@spwn/node', 'apt');
        // Then - only that selection changes
        expect(sized(saved)).toBe(false);
        expect(saved.plugins?.map(pluginName)).toStrictEqual(['@spwn/node', '@spwn/qmd']);
        expect(renderSource(source, saved)).toContain('via: apt');
        expect(parseDraft(renderSource(source, saved))).toStrictEqual(saved);
    });

    test('an unchanged file round trips byte for byte and editing keeps comments', () => {
        // Given - a file with local annotations
        const draft = parseDraft(source);
        // When - the owner changes the summary
        const edited = renderSource(source, { ...draft, summary: 'A new name' });
        // Then - the annotations survive the edit
        expect(renderSource(source, draft)).toBe(source);
        expect(edited).toContain('# Keep these steps in order');
        expect(edited).toContain('# our runtime');
        expect(edited).toContain('# keep me');
        expect(edited).toContain('"Europe/Paris"');
    });

    test('changing a package manager preserves comments inside that same selection', () => {
        // Given - a note about the local package policy
        const original =
            'kind: machinefile\nplugins:\n  - name: node\n    via: mise # follows the OS policy\n';
        // When - the owner changes only the manager
        const yaml = renderSource(original, changeMethod(parseDraft(original), 'node', 'apt'));
        // Then - the annotation stays next to the edited field
        expect(yaml).toContain('via: apt # follows the OS policy');
    });

    test('adding and removing keep manager choices and never reactivate a parent list', () => {
        // Given - a pinned plugin with a parent
        const draft = parseDraft(source);
        // When - its last direct selection goes away
        const one = toggleEntry(draft, 'plugins', '@spwn/qmd');
        const zero = toggleEntry(one, 'plugins', '@spwn/node');
        // Then - the empty override remains explicit
        expect(one.plugins).toStrictEqual([{ name: '@spwn/node', via: 'mise' }]);
        expect(zero.plugins).toStrictEqual([]);
        expect(parseDraft(renderSource(source, one))).toStrictEqual(one);
        expect(renderSource(source, one)).toContain('# our runtime');
        expect(changeMethod(one, '@spwn/node', '').plugins).toStrictEqual(['@spwn/node']);
    });

    test.each([
        'plugins: [node, {name: node, via: mise}]',
        'plugins: [{name: node, via: false}]',
        'plugins: [{name: node, via: ""}]',
        'plugins: [{via: mise}]',
        'plugins: [&p node, *p]',
        'extends: [base, 3]',
        'size: { memory: 4 }',
        'size: { disk: null }',
        'size: { cpus: "4" }',
        'size: { cpus: 2.5 }',
        'size: { extra: 1 }',
        'size: []',
        'image: []',
    ])('invalid selections fail before drawing (%s)', (record) => {
        // Given - a malformed definition
        const text = `kind: machinefile\n${record}`;
        // When - the editor reads the source
        const tryReading = () => parseDraft(text);
        // Then - the GUI does not normalize the mistake
        expect(tryReading).toThrow(/Use|Choose|anchor|alias/u);
    });

    test('a saved method survives a different mapping key order', () => {
        // Given - the author placed the installer before the plugin name
        const original = 'kind: machinefile\nplugins: [{ via: apt, name: node }]\n';
        const doc = changeMethod(parseDraft(original), 'node', 'mise');
        const text = renderSource(original, doc);
        const first = { doc, origin: 'import', source: text, baseline: original };
        // When - this window restores the edited draft
        const drafts = restoreDrafts(JSON.stringify({ first }));
        // Then - a different order of the same keys cannot erase the draft
        expect(drafts).toStrictEqual({ first });
        expect(text).toBe(original.replace('apt', 'mise'));
    });

    test('storage keeps a local source and its annotations without trusting a second payload', () => {
        // Given - a snapshot and a different document under the same name
        const doc = parseDraft(source);
        const first = { doc, origin: 'import', source, baseline: source };
        const bad = { ...first, source: 'kind: plugin' };
        // When - the window restores its drafts
        const drafts = restoreDrafts(JSON.stringify({ first, bad }));
        // Then - it cannot copy content that did not match the edited file
        expect(drafts).toStrictEqual({ first });
    });
});
