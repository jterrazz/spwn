import { document as decoded } from '@spwn/core/engine/documenttest';
import { sound } from '@spwn/core/kernel/page/document';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the pages the demo draws as the approved reference draws them, which the kernel's check refuses: each with
// the refusal and why. Each waits for the kernel or the reference to give way, and a page that is no longer refused
// leaves this list.
const drawnAsTheReference: Readonly<
    Record<string, { readonly refused: string; readonly why: string }>
> = {
    'machine/at:linux-dev': {
        refused: 'the page offers 3 next steps: a page ends with two at most',
        why: 'the reference heads a running machine with Open terminal, Stop and Delete',
    },
    'machine/at:macos-dev': {
        refused: 'the page offers 3 next steps: a page ends with two at most',
        why: 'the reference heads a running machine with Open terminal, Stop and Delete',
    },
    'around/settings': {
        refused: 'block 3: a paragraph has no title or no words',
        why: 'the reference closes Permissions with a paragraph under no title',
    },
    'machine/library': {
        refused: 'block 1: a line of "What it holds" has no label, or a part of no kind',
        why: 'the reference draws each pack of a Machinefile after the first on a line with no label',
    },
    'machine/library/studio/templates/agent-bench': {
        refused: 'block 1: a line of "What it holds" has no label, or a part of no kind',
        why: 'the reference draws each pack of a Machinefile after the first on a line with no label',
    },
    'machine/library/yours/machinefiles/web-workstation': {
        refused: 'block 1: a line of "What it holds" has no label, or a part of no kind',
        why: 'the reference draws each pack of a Machinefile after the first on a line with no label',
    },
};

// value: the entries of an object read from JSON, sorted by their keys; none for anything else.
function entries(read: unknown): readonly (readonly [string, unknown])[] {
    return typeof read === 'object' && read !== null && !Array.isArray(read)
        ? Object.entries(read).toSorted(([one], [other]) => one.localeCompare(other))
        : [];
}

// value: what the kernel says of one document the demo writes: why it would not send it, or nothing.
function judged(raw: unknown): string {
    try {
        return sound(decoded(JSON.stringify(raw)));
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('documents', () => {
    // invariant: every document the desktop's demo answers, on every page a press reaches and under each option of its
    // pickers, is one the kernel would send: read into its types and judged by its check, so a page the demo draws and
    // no part of the program could write is red here. A page drawn as the reference draws it is refused as listed
    // above, and by nothing else.
    test('testEveryDocumentTheDemoAnswersIsSound', () => {
        // Given - every document the demo writes, by page and by what it was asked
        const demo = join(import.meta.dir, '../../../../desktop/specs/pages/demo.json');
        const written = entries(JSON.parse(readFileSync(demo, 'utf8')));

        // When - each is judged by the kernel
        const wrong = written.flatMap(([page, answers]) =>
            entries(answers).flatMap(([asked, raw]) => {
                const said = judged(raw);
                const want = drawnAsTheReference[page]?.refused ?? '';
                return said === want ? [] : [`${page}, asked ${asked}: ${said || 'sound'}`];
            }),
        );

        // Then - the demo answers pages, each listed page is written and refused as listed, and every other is sound
        const pages = new Set(written.map(([page]) => page));
        expect(pages.size).toBeGreaterThan(0);
        expect(Object.keys(drawnAsTheReference).filter((page) => !pages.has(page))).toStrictEqual(
            [],
        );
        expect(wrong).toStrictEqual([]);
    });
});
