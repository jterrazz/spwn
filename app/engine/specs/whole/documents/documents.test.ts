import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { document } from '@spwn/core/engine/documenttest';
import { sound } from '@spwn/core/kernel/page/document';

// value: the pages the demo draws as the approved reference draws them, which the kernel's check refuses: each with
// value: the refusal and why. Each waits for the kernel or the reference to give way, and a page that is no longer
// value: refused leaves this list.
const drawnAsTheReference: Readonly<Record<string, { readonly refused: string; readonly why: string }>> = {
    'around/settings': {
        refused: 'block 3: a paragraph has no title or no words',
        why: 'the reference closes Permissions with a paragraph under no title',
    },
    'machine/at:linux-dev': {
        refused: 'the page offers 3 next steps: a page ends with two at most',
        why: 'the reference heads a running machine with Open terminal, Stop and Delete',
    },
    'machine/at:macos-dev': {
        refused: 'the page offers 3 next steps: a page ends with two at most',
        why: 'the reference heads a running machine with Open terminal, Stop and Delete',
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

const written = fileURLToPath(new URL('../../../../desktop/specs/pages/demo.json', import.meta.url));

function judged(raw: unknown): string {
    try {
        return sound(document(JSON.stringify(raw)));
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what the check says of every document the demo writes, page by page and asked by asked, in the order of their
// value: names; a page written as none, `null`, says nothing.
function verdicts(pages: Readonly<Record<string, Readonly<Record<string, unknown>> | null>>): readonly (readonly [
    page: string,
    asked: string,
    said: string,
])[] {
    return Object.keys(pages)
        .toSorted()
        .flatMap((page) => {
            const asked = pages[page] ?? {};
            return Object.keys(asked)
                .toSorted()
                .map((one) => [page, one, judged(asked[one])] as const);
        });
}

describe('the documents of the demo', () => {
    // invariant: every document the desktop's demo answers, on every page a press reaches and under each option of
    // invariant: its pickers, is one the kernel would send: read into its types and judged by its check, so a page the
    // invariant: demo draws and no part of the program could write is red here. A page drawn as the reference draws it
    // invariant: is refused as listed above, and by nothing else.
    test('testEveryDocumentTheDemoAnswersIsSound: every page the demo writes is sound, but the ones drawn as the reference, each refused as listed', () => {
        // Given - the documents the stories of the demo wrote
        const pages = JSON.parse(readFileSync(written, 'utf8')) as Readonly<
            Record<string, Readonly<Record<string, unknown>> | null>
        >;
        const said = verdicts(pages);

        // Then - the demo answers pages, each listed page is refused as listed, and every other one is sound
        expect(said.length > 0).toBe(true);
        expect(
            said.filter(([page, , verdict]) => verdict !== (drawnAsTheReference[page]?.refused ?? '')),
        ).toStrictEqual([]);
        expect(
            Object.keys(drawnAsTheReference).filter((page) => !said.some(([one]) => one === page)),
        ).toStrictEqual([]);
    });
});
