import { servers } from '@spwn/extensions/servers';
import { settled } from '@spwn/test/double';

import { defineCall } from '../../../extension/bind.ts';
import { machineSpace } from '../../../extension/extension.ts';
import type { Extension } from '../../../extension/extension.ts';
import { serve } from '../../../kernel/command/wire.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: a part whose one call is confirmed by the name of the machine it acts on, and answers that machine's id.
function aimed(): Extension {
    return {
        calls: [
            defineCall({
                command: {
                    names: true,
                    on: 'machine',
                    plans: true,
                    question: { detail: 'It is struck.', loses: 'Nothing.', title: 'Strike it?' },
                    refuses: [],
                },
                declaration: {
                    answers: wire.document('', { id: wire.text() }),
                    confirm: () => ({ consequence: 'the machine struck' }),
                    errors: [],
                    example: 'aimed strike --on dev --confirm dev',
                    inputs: {},
                    mark: 'confirm',
                    name: 'aimed.strike',
                    summary: 'Strike the machine named.',
                },
                run: async (_context, machine) => await Promise.resolve({ id: machine.name() }),
            }),
        ],
        name: 'aimed',
        space: machineSpace,
        summary: 'A part of the proofs that strikes the machine named.',
    };
}

type Record = { readonly id: string; readonly made: string; readonly name: string };

const box: Record = { id: 'dev', made: '2026-11-30T00:00:00Z', name: 'Build Box' };

// value: the record of a machine written as it is now, whoever wrote it last.
async function recorded(on: Fleet, one: Record): Promise<void> {
    const row = { image: 'base', kind: 'machine-record', system: 'linux', ...one };
    await on.shelf.put(
        background(),
        'machine.machines',
        one.id,
        encoder.encode(JSON.stringify(row)),
    );
}

// value: a line as a window sends it, and what the engine told of it.
async function asked(on: Fleet, line: object): Promise<string> {
    let unread: Uint8Array | undefined = encoder.encode(`${JSON.stringify(line)}\n`);
    let told = '';
    const read = async (): Promise<Uint8Array | undefined> => {
        const next = unread;
        unread = undefined;
        return await Promise.resolve(next);
    };
    const write = (bytes: Uint8Array): void => {
        told += decoder.decode(bytes);
    };
    await serve(background(), { read, write }, on.calls);
    return told;
}

// value: the mark a line of the engine carries.
function markIn(told: string): string {
    return /"seen":"(?<mark>[^"]+)"/u.exec(told)?.groups?.mark ?? 'none';
}

type Line = {
    readonly call: string;
    readonly input?: object;
    readonly seen?: string;
    readonly target?: string;
    readonly typed: string;
};

// value: the same line, its word taken, then sent again with the exact name, or the id when it was typed, and
// the mark of the question the engine answered it by, as a window does: these guests are of before identities were kept.
async function answered(on: Fleet, line: Line): Promise<string> {
    const told = await asked(on, line);
    return told.includes('"machine.unproved"')
        ? await asked(on, {
              ...line,
              seen: markIn(told),
              typed: line.typed === box.id ? box.id : box.name,
          })
        : told;
}

// value: dev under the name Build Box beside lab, both stopped, and the mark a window was served of dev.
async function ground(): Promise<readonly [Fleet, string]> {
    const laid = ['dev', 'lab'].map((name) => ({ name, running: false }));
    const on = await fleet(laid, { extensions: [aimed(), servers()] });
    await recorded(on, box);
    const [, shown] = await on.run('machines', 'show', 'dev');
    return [on, markIn(shown)];
}

const struck = { answer: { id: 'dev' } };
const deleted = { answer: { id: 'dev', name: 'Build Box' } };
const calls = ['machines.delete', 'aimed.strike'] as const;

// value: every call held to the mark of its question here: a machine is marked as a server by its name too.
const marked = [...calls, 'servers.enable'] as const;

// value: what a person or a script types, and what the refusal says of it; nothing when it is a word.
const typings = [
    ['the name shown', 'Build Box', undefined],
    ['the id', 'dev', undefined],
    [
        'the name in another case',
        'build box',
        ['confirmation.mismatch', 'the command acts on Build Box'],
    ],
    ['the id in another case', 'DEV', ['confirmation.mismatch', 'the command acts on Build Box']],
    [
        'the name of another machine',
        'lab',
        ['confirmation.mismatch', 'the command acts on Build Box'],
    ],
    ['nothing', '', ['confirmation.name-needed', '']],
] as const;

// value: what became of dev while the question was open.
const since = [
    ['renamed', { ...box, name: 'Work Box' }],
    ['made again under its name', { ...box, made: '2026-12-02T00:00:00Z' }],
] as const;

function both<T extends readonly unknown[]>(rows: readonly T[]) {
    return calls.flatMap((call) => rows.map((row) => [call, ...row] as const));
}

afterEach(settled);

describe('typed', () => {
    afterEach(released);

    test.each(both(typings))('%s with %s typed', async (call, _what, typed, refused) => {
        // Given - dev, shown as Build Box
        const [on, seen] = await ground();

        // When - a window asks the act on its id, with that typed
        const told = await answered(on, { call, seen, target: 'dev', typed });
        const [, listed] = await on.run('machines', 'list');

        // Then - the name shown and the id alone are its word, and a refusal says the name to type
        const goes = refused === undefined;
        const answer = call === 'machines.delete' ? deleted : struck;
        expect(goes ? JSON.parse(told) : refused.every((one) => told.includes(one))).toStrictEqual(
            goes ? answer : true,
        );
        expect(listed.includes('"id":"dev"')).toBe(!(goes && call === 'machines.delete'));
    });

    test.each(marked.flatMap((call) => since.map((row) => [call, ...row] as const)))(
        '%s on a machine %s since the question',
        async (call, _what, now) => {
            // Given - dev, shown as Build Box, then changed
            const [on, seen] = await ground();
            await recorded(on, now);

            // When - the window sends the name it showed, the id, then the name it has now, with the mark it was served
            const told = [];
            for (const typed of ['Build Box', 'dev', now.name]) {
                told.push(await asked(on, { call, seen, target: 'dev', typed }));
            }
            const [, listed] = await on.run('machines', 'list');
            const [, kept] = await on.run('servers', 'list', '--on', 'dev');

            // Then - each is asked again by the name it has now, and the machine stands, no server
            expect([
                told.map(
                    (one) =>
                        one.includes('"code":"confirmation.changed"') &&
                        one.includes(`${now.name}, whose id is dev`),
                ),
                listed.includes('"id":"dev"'),
                JSON.parse(kept),
            ]).toStrictEqual([[true, true, true], true, { servers: [] }]);
        },
    );

    test('the plan of an enable carries the mark its name is judged with', async () => {
        // Given - the plan of an enable of dev, read as a window reads it
        const [on, seen] = await ground();
        const line = { call: 'servers.enable', input: { machine: 'dev' } };
        const mark = markIn(await asked(on, { ...line, planned: true }));

        // When - its name is typed with that mark, then dev is made again and it is typed once more
        const enable = { call: 'servers.enable', seen: mark, target: 'dev', typed: 'Build Box' };
        const first = await asked(on, enable);
        await recorded(on, { ...box, made: '2026-12-02T00:00:00Z' });
        const again = await asked(on, enable);

        // Then - it is the mark of the machine, it lets the first go, and the machine of now is asked about anew
        expect([mark, first.includes('"server":true')]).toStrictEqual([seen, true]);
        expect(again).toContain('"code":"confirmation.changed"');
    });

    test.each(calls)('%s on one of two machines of one name', async (call) => {
        // Given - dev and lab, both shown as Build Box
        const [on] = await ground();
        await recorded(on, { ...box, id: 'lab' });

        // When - the name is typed, then the id
        const told = await asked(on, { call, target: 'dev', typed: 'Build Box' });
        const byId = await answered(on, { call, target: 'dev', typed: 'dev' });
        const [, listed] = await on.run('machines', 'list');

        // Then - the name is refused with both ids, and the id is the word for that one alone
        expect([
            told.includes('"code":"confirmation.name-shared"'),
            told.includes('Build Box: dev, lab'),
            JSON.parse(byId),
            listed.includes('"id":"lab"'),
        ]).toStrictEqual([true, true, call === 'machines.delete' ? deleted : struck, true]);
    });

    test.each(both([['DEV'], ['build box'], ['Build Box'], ['dev']]))(
        '%s asked by %s with that very text typed and no mark goes as it did',
        async (call, word) => {
            // Given - dev, shown as Build Box
            const [on] = await ground();

            // When - a face of before asks it by a word that finds it, the same typed again
            const told = await answered(on, { call, target: word, typed: word });

            // Then - it is its word, as before a name was judged
            expect(JSON.parse(told)).toStrictEqual(call === 'machines.delete' ? deleted : struck);
        },
    );

    test('a command takes the name a list shows, and a script never answers the doubt of a guest', async () => {
        // Given - dev, shown as Build Box
        const [on] = await ground();

        // When - it is struck and deleted from a terminal, once its old name typed, then the one it has
        const [exit, out] = await on.run('machines', 'delete', 'dev', '--confirm', 'Build Box');
        const lines = [
            await on.run('aimed', 'strike', '--on', 'dev', '--confirm', 'Build Box'),
            await on.run('machines', 'delete', 'dev', '--confirm', 'Old Box'),
            [exit, out],
        ];

        // Then - the name it has is the word, and the delete then waits for a person
        expect(lines).toStrictEqual([
            [0, '{"id":"dev"}', ''],
            [2, '', 'confirmation.mismatch: Old Box, where the command acts on Build Box'],
            [2, ''],
        ]);
    });

    test('the name in another case never answers a doubt, though the command was written with it', async () => {
        // Given - dev, shown as Build Box, and the question a delete written in small letters raised
        const [on] = await ground();
        const line = { call: 'machines.delete', target: 'build box', typed: 'build box' };
        const doubt = markIn(await asked(on, line));

        // When - that same text answers the question, then the name it has
        const small = await asked(on, { ...line, seen: doubt });
        const exact = await asked(on, { ...line, seen: doubt, typed: 'Build Box' });

        // Then - only the exact name is the word
        expect([doubt.startsWith('doubt:'), small.includes('confirmation.mismatch')]).toStrictEqual(
            [true, true],
        );
        expect(JSON.parse(exact)).toStrictEqual(deleted);
    });
});
