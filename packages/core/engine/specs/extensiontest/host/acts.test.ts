import { defineCall } from '../../../../extension/bind.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { ask, asks } from '../../../../kernel/page/button.ts';
import { document as drawing } from '../../../../kernel/page/document.ts';
import type { Document } from '../../../../kernel/page/document.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { offers, reads, unanswered, validate } from '../../../host/host.ts';

const shelf = wire.document('', { machine: wire.text() });

const shelved = {
    answers: shelf,
    errors: [],
    example: 'shelf read dev',
    inputs: {},
    mark: 'reads',
    name: 'shelf.read',
    summary: 'Read the shelf.',
} as const;

const emptied = {
    ...shelved,
    example: 'shelf empty dev',
    name: 'shelf.empty',
    summary: 'Empty the shelf.',
};

const read = async (): Promise<{ readonly machine: string }> =>
    await Promise.resolve({ machine: 'dev' });

// value: a document whose head offers a button that makes the call `pressed`.
function pressing(pressed: string): Document {
    return drawing({
        actions: [
            ask({
                asks: asks({ kind: 'none' }),
                call: pressed,
                label: 'Empty',
                target: 'dev',
                weight: 'plain',
            }),
        ],
        says: 'dev · the shelf',
    });
}

// value: an extension of one page whose head offers the call `pressed`, and that declares `declared` as its acts.
function offering(pressed: string, ...declared: readonly string[]): Extension {
    const drawn = (): Document => pressing(pressed);
    return {
        calls: [
            defineCall({
                declaration: shelved,
                run: read,
                command: { on: 'machine', refuses: [] },
            }),
            defineCall({
                declaration: emptied,
                run: read,
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'shelf',
        pages: [
            {
                acts: declared,
                answers: shelved.name,
                blocks: drawn,
                icon: 'plug',
                id: 'shelf',
                order: 9,
                pattern: 'table',
                title: 'Shelf',
            },
        ],
        space: 'machine',
        summary: 'A shelf a page empties.',
    };
}

async function unopened(): Promise<Machine> {
    return await Promise.resolve(newMachine('dev', offering(emptied.name)));
}

async function refusalOf(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function first(e: Extension): NonNullable<Extension['pages']>[number] {
    const [one] = e.pages ?? [];
    if (one === undefined) {
        throw new Error('the extension of the proof has no page');
    }
    return one;
}

// value: a part of the core of one page whose head offers the call `pressed`, which it declares as its one act.
function core(pressed: string): Extension {
    const part = offering(pressed, pressed);
    const tallied = {
        ...shelved,
        example: 'tally read',
        name: 'tally.read',
        summary: 'Read the tally.',
    };
    return {
        calls: [defineCall({ declaration: tallied, run: read })],
        name: 'tally',
        pages: [{ ...first(part), answers: 'tally.read', id: 'tally' }],
        summary: part.summary,
    };
}

describe('acts', () => {
    test('testAPageOffersOnlyTheActsItDeclares: the core holds no page that offers what is no call of its extension, and a document whose button makes a call its page did not declare never reaches a face', async () => {
        // Given - a page that declares its one act, one that declares an act that is no call, and one that declares none
        const declared = offering(emptied.name, emptied.name);
        const undeclared = offering(emptied.name);

        // When - each is held and read
        const held = validate(declared)?.message ?? '';
        const drawn = await refusalOf(
            reads(declared, first(declared), unopened)?.(background(), 'dev', '') ??
                Promise.resolve(),
        );
        const burnt = validate(offering(emptied.name, emptied.name, 'shelf.burn'))?.message ?? '';
        const refused = await refusalOf(
            reads(undeclared, first(undeclared), unopened)?.(background(), 'dev', '') ??
                Promise.resolve(),
        );

        // Then - the first is held and drawn, the second refused when composed, the third never reaches a face
        expect([held, drawn]).toStrictEqual(['', '']);
        expect(burnt).toContain('offers the act "shelf.burn", which is no call of the extension');
        expect(refused).toContain(
            'the page shelf offers the call "shelf.empty", which is none of the acts it declares',
        );
    });

    test('testAPartOfTheCoreDeclaresTheCallsOfTheCoreAlone: a part of the core may declare the call of another brick of the core, never the call of an extension, nor a name that is no call', () => {
        // Given - a part of the core that declares a call of the core, of an extension, and a name that is no call
        const ofTheCore = validate(core('needs.fix'), offering(emptied.name, emptied.name));
        const ofAnExtension = validate(core(emptied.name), offering(emptied.name, emptied.name));
        const noCall = validate(core('burn'));

        // Then - the first is held, the other two refused, each naming the act
        expect(ofTheCore).toBeUndefined();
        expect(ofAnExtension?.message).toContain(
            'tally: the page tally offers the act "shelf.empty", the call of the extension shelf: a part of the core declares the calls of the core alone',
        );
        expect(noCall?.message).toContain(
            'tally: the page tally offers the act "burn", which is no call named <brick>.<verb>',
        );
    });

    test('a document offers the calls of the acts its page declares and no other', () => {
        // Given - a document whose button makes one call
        const document = pressing(emptied.name);

        // When - it is held against the acts of its page, declared and not
        const declared = offers('shelf', [emptied.name], document);
        const undeclared = offers('shelf', [], document);

        // Then - the declared act lets it through, and the missing one names the call
        expect(declared).toBeUndefined();
        expect(undeclared?.message).toBe(
            'the page shelf offers the call "shelf.empty", which is none of the acts it declares',
        );
    });

    test('an act a part of the core declares is a call the program answers, held once every call is composed', () => {
        // Given - a part of the core that offers `needs.fix`, and the calls the program composed, with and without it
        const part = core('needs.fix');
        const machine = newMachine('dev', part);
        const composed = (part.calls ?? []).map((bound) => bound(machine));
        const fixing = defineCall({
            declaration: {
                ...shelved,
                example: 'needs fix dev',
                name: 'needs.fix',
                summary: 'Fix it.',
            },
            run: read,
        })(machine);

        // When - the acts are judged against each, and an extension of a space is judged by neither
        const missing = unanswered([part], composed);
        const answered = unanswered([part], [...composed, fixing]);
        const spaced = unanswered([offering(emptied.name, 'x.y')], []);

        // Then - only the part whose act no call answers is refused
        expect(missing).toBe(
            'tally: the page tally offers the act "needs.fix", which no brick of the program answers',
        );
        expect(answered).toBe('');
        expect(spaced).toBe('');
    });
});
