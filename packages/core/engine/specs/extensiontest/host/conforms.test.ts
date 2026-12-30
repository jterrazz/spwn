import { example } from '@spwn/extensions/example';

import { defineConfiguration } from '../../../../extension/bind.ts';
import type { Call } from '../../../../extension/command.ts';
import type { Extension } from '../../../../extension/extension.ts';
import { Key } from '../../../../extension/key.ts';
import type { Meta } from '../../../../kernel/call/meta.ts';
import { changed, untold } from '../../../../kernel/confirmation/known.ts';
import { failed } from '../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../kernel/failure/mode.ts';
import { document } from '../../../../kernel/page/document.ts';
import { conformances } from '../../../__tests__/extensiontest/conforms.ts';

const held = 'the extension: the core can hold it';
const called = 'a call: it says how it is used and how each failure is repaired';
const answered = 'a page: the call that answers it destroys nothing';
const sound =
    'a page of blocks: its presenter answers a sound document of its pattern, for an answer that holds nothing';
const refusing = 'a page of blocks: its presenter refuses what is no document';
const keyed = 'a key: it refuses a document that is not its own';
const checked = 'a check: it answers on a machine that answers nothing';
const briefed = 'a brief: it says its line on a machine that answers nothing';
const configuring = 'a configuration: every key says what it is for, and a secret has no default';
const granted = 'a grant: nothing is reached that is not declared';

async function refused(e: Extension): Promise<Readonly<Record<string, readonly string[]>>> {
    const found: Record<string, readonly string[]> = {};
    for (const [name, refusals] of conformances(e)) {
        const said = await refusals();
        if (said.length > 0) {
            found[name] = said;
        }
    }
    return found;
}

function readCall(): Call {
    const [call] = example().calls ?? [];
    if (call === undefined) {
        throw new Error('the specimen binds no call');
    }
    return call;
}

function altered(change: Partial<Meta>): Call {
    const call = readCall();
    return (machine) => {
        const handler = call(machine);
        return { invoke: handler.invoke, meta: () => ({ ...handler.meta(), ...change }) };
    };
}

function shownPage(): NonNullable<Extension['pages']>[number] {
    const [page] = example().pages ?? [];
    if (page === undefined) {
        throw new Error('the specimen shows no page');
    }
    return page;
}

describe('conforms', () => {
    test.each(conformances(example()))('the specimen conforms: %s', async (_name, refusals) => {
        // Given - the specimen, and one concept of the API
        // When - the concept is run on it
        const said = await refusals();

        // Then - it says nothing against the specimen
        expect(said).toStrictEqual([]);
    });

    test('the suite names the ten concepts of the API in the order the API lists them', () => {
        // Given - the specimen
        const e = example();

        // When - the suite is drawn for it
        const names = conformances(e).map(([name]) => name);

        // Then - the ten concepts are there in order
        expect(names).toStrictEqual([
            held,
            called,
            answered,
            sound,
            refusing,
            keyed,
            checked,
            briefed,
            configuring,
            granted,
        ]);
    });

    test('an extension the core cannot hold is refused by the first concept', async () => {
        // Given - the specimen with a name no extension may take
        const e = { ...example(), name: 'Not A Noun' };

        // When - the suite runs
        const found = await refused(e);

        // Then - the first concept says why the core refuses it
        expect(found[held]).toStrictEqual([
            'extension.refused: Not A Noun: its name is not lowercase letters, digits and dashes',
        ]);
    });

    test('a call that has no summary, or an example that is not its own command, or a failure of another extension, is refused', async () => {
        // Given - the specimen whose call says nothing of itself, whose example names another noun, and whose failure is another extension's
        const other = new Mode({
            code: 'other.unanswered',
            repair: 'ask the other',
            type: failed,
            when: 'the other did not answer',
        });
        const bare = { ...example(), calls: [altered({ summary: '' })] };
        const strange = { ...example(), calls: [altered({ example: 'other read dev' })] };
        const foreign = { ...example(), calls: [altered({ errors: [changed, untold, other] })] };

        // When - the suite runs on each
        const found = [await refused(bare), await refused(strange), await refused(foreign)];

        // Then - each is refused by name, with the call it is about
        const unsaid = 'example.read: its summary is empty, or its example is not its own command';
        expect(found.map((each) => each[called])).toStrictEqual([
            [unsaid],
            [unsaid],
            [
                "example.read: the failure other.unanswered is not the extension's own, or has no repair",
            ],
        ]);
    });

    test('a page answered by a call that asks for a confirmation is refused', async () => {
        // Given - the specimen whose call that answers its page asks for a confirmation
        const e = { ...example(), calls: [altered({ confirms: true })] };

        // When - the suite runs
        const found = await refused(e);

        // Then - the page is named with the call
        expect(found[answered]).toStrictEqual([
            'the page example is answered by example.read, which asks for a confirmation',
        ]);
    });

    test('a presenter that says nothing is refused, and one that draws what is no document is refused', async () => {
        // Given - the specimen whose presenter draws a page with no sentence whatever it is handed
        const e = {
            ...example(),
            pages: [{ ...shownPage(), blocks: () => document({ blocks: [], says: '' }) }],
        };

        // When - the suite runs
        const found = await refused(e);

        // Then - the first concept names the sentence it lacks, and the second that it drew what is no document
        expect(found[sound]?.[0]).toBe('the page example: the page does not say its sentence');
        expect(found[refusing]).toStrictEqual([
            'the page example: its presenter drew what is no document',
        ]);
    });

    test('a key that plans a document it does not declare is refused', async () => {
        // Given - the specimen with a key that plans whatever it is handed
        const e = {
            ...example(),
            keys: [new Key({ name: 'loose', plan: async () => await Promise.resolve([]) })],
        };

        // When - the suite runs
        const found = await refused(e);

        // Then - the key is named
        expect(found[keyed]).toStrictEqual([
            'the key loose planned a document it does not declare',
        ]);
    });

    test('a check that fails on a machine that answers nothing is refused', async () => {
        // Given - the specimen with a check that throws
        const e = {
            ...example(),
            checks: [
                {
                    name: 'broken',
                    read: async () => await Promise.reject(new Error('the machine is missing')),
                },
            ],
        };

        // When - the suite runs
        const found = await refused(e);

        // Then - the check is named with why it failed
        expect(found[checked]).toStrictEqual([
            'the check broken fails where it should find: the machine is missing',
        ]);
    });

    test('a brief of several lines is refused', async () => {
        // Given - the specimen whose page says two lines of a machine
        const e = {
            ...example(),
            pages: [{ ...shownPage(), brief: async () => await Promise.resolve('one\ntwo') }],
        };

        // When - the suite runs
        const found = await refused(e);

        // Then - the page is named with what it said
        expect(found[briefed]).toStrictEqual([
            String.raw`the page example says "one\ntwo": it owes the overview and the menu bar one line`,
        ]);
    });

    test('a key of the configuration whose sentence ends with a full stop is refused', async () => {
        // Given - the specimen whose one key has a sentence that ends with a full stop
        const e = {
            ...example(),
            configuration: defineConfiguration({
                fields: {
                    word: {
                        default: 'welcome',
                        help: 'The word it says.',
                        json: 'word',
                        kind: 'text',
                    },
                },
                summary: 'How the specimen runs.',
            }),
        };

        // When - the suite runs
        const found = await refused(e);

        // Then - the key is named
        expect(found[configuring]).toStrictEqual([
            'the key word: its sentence is a line with no full stop, which the reference page ends',
        ]);
    });

    test('a reach no grant declares is refused, once for each reach', async () => {
        // Given - the specimen that declares no grant, though it runs commands on a machine
        const e = { ...example(), grants: [] };

        // When - the suite runs
        const found = await refused(e);

        // Then - the grant it reaches is named, and the core that cannot hold it without that grant says so first
        expect([...new Set(found[granted])]).toStrictEqual([
            'it reaches run-on-machine, which its grants do not declare',
        ]);
        expect(Object.keys(found)).toStrictEqual([held, granted]);
    });
});
