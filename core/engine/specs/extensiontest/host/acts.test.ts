import { bind } from '../../../../extension/bind.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { ask, asks } from '../../../../kernel/page/button.ts';
import * as page from '../../../../kernel/page/document.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { reads, validate } from '../../../host/host.ts';
import { Probe } from '../__setup__/conforms.ts';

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

// value: an extension of one page whose head offers the call `pressed`, and that declares `declared` as its acts.
function offering(pressed: string, ...declared: readonly string[]): Extension {
    const drawn = (): page.Document =>
        page.document({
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
    return {
        calls: [bind(shelved, read), bind(emptied, read)],
        commands: [
            { call: shelved.name, on: 'machine', refuses: [] },
            { call: emptied.name, on: 'machine', refuses: [] },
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
    return await Promise.resolve(new Probe());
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
        calls: [bind(tallied, read)],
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
            'the page shelf offers the call shelf.empty, which is none of the acts it declares',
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
});
