import type { Extension } from '../../../extension/extension.ts';
import type { Machine } from '../../../extension/machine.ts';
import { brick, verb } from '../../../kernel/call/meta.ts';
import type { Handler } from '../../../kernel/call/meta.ts';
import { given } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { changed, untold } from '../../../kernel/confirmation/known.ts';
import { fits, sound } from '../../../kernel/page/document.ts';
import type { Document } from '../../../kernel/page/document.ts';
import { section, validate } from '../../host/host.ts';
import { refusal } from '../../host/refusal.ts';
import { probe } from './probe.ts';

type Refusals = (e: Extension) => Promise<readonly string[]>;

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function bound(e: Extension, machine: Machine): readonly Handler[] {
    return (e.calls ?? []).map((call) => call(machine));
}

async function attempt(act: () => Promise<unknown>): Promise<string | undefined> {
    try {
        await act();
        return undefined;
    } catch (error) {
        return said(error);
    }
}

const held: Refusals = async (e) => {
    const wrong = validate(e);
    return await Promise.resolve(wrong === undefined ? [] : [wrong.message]);
};

// value: what is wrong with a part of the core alone: the acts it offers are judged with every part beside it.
const heldInTheCore: Refusals = async (e) => {
    const wrong = refusal(e, true);
    return await Promise.resolve(wrong === '' ? [] : [wrong]);
};

// invariant: a failure a call declares is its extension's own, but for the two of the core a call answers when what it
// would take is no longer what its question showed, or could not be told.
const called: Refusals = async (e) => {
    const refused: string[] = [];
    for (const handler of bound(e, probe().machine)) {
        const meta = handler.meta();
        if (meta.summary === '' || !meta.example.startsWith(`${brick(meta)} ${verb(meta)}`)) {
            refused.push(
                `${meta.name}: its summary is empty, or its example is not its own command`,
            );
        }
        for (const mode of meta.errors) {
            if (
                !(mode === changed || mode === untold || mode.code.startsWith(`${e.name}.`)) ||
                mode.when === '' ||
                mode.repair === ''
            ) {
                refused.push(
                    `${meta.name}: the failure ${mode.code} is not the extension's own, or has no repair`,
                );
            }
        }
    }
    return await Promise.resolve(refused);
};

const answered: Refusals = async (e) => {
    const refused: string[] = [];
    for (const shown of e.pages ?? []) {
        for (const handler of bound(e, probe().machine)) {
            const meta = handler.meta();
            if (meta.name === shown.answers && meta.confirms) {
                refused.push(
                    `the page ${shown.id} is answered by ${meta.name}, which asks for a confirmation`,
                );
            }
        }
    }
    return await Promise.resolve(refused);
};

const drawn: Refusals = async (e) => {
    const refused: string[] = [];
    for (const shown of e.pages ?? []) {
        if (shown.blocks === undefined) {
            continue;
        }
        let document: Document;
        try {
            document = shown.blocks('{}');
        } catch (error) {
            refused.push(
                `the page ${shown.id}: its presenter fails on an answer that holds nothing: ${said(error)}`,
            );
            continue;
        }
        for (const wrong of [sound(document), fits(document, shown.pattern)]) {
            if (wrong !== '') {
                refused.push(`the page ${shown.id}: ${wrong}`);
            }
        }
    }
    return await Promise.resolve(refused);
};

const undrawn: Refusals = async (e) => {
    const refused: string[] = [];
    for (const shown of e.pages ?? []) {
        if (shown.blocks === undefined) {
            continue;
        }
        try {
            shown.blocks('[');
            refused.push(`the page ${shown.id}: its presenter drew what is no document`);
        } catch {
            continue;
        }
    }
    return await Promise.resolve(refused);
};

const keyed: Refusals = async (e) => {
    const refused: string[] = [];
    for (const key of e.keys ?? []) {
        const { plan } = key;
        if (plan === undefined) {
            continue;
        }
        const failed = await attempt(
            async () =>
                await plan(given(background()), probe().machine, '{"no-key-declares-this":true}'),
        );
        if (failed === undefined) {
            refused.push(`the key ${key.name} planned a document it does not declare`);
        }
    }
    return refused;
};

const checked: Refusals = async (e) => {
    const refused: string[] = [];
    for (const check of e.checks ?? []) {
        const failed = await attempt(
            async () => await check.read(given(background()), probe().machine),
        );
        if (failed !== undefined) {
            refused.push(`the check ${check.name} fails where it should find: ${failed}`);
        }
    }
    return refused;
};

const briefed: Refusals = async (e) => {
    const refused: string[] = [];
    for (const shown of e.pages ?? []) {
        const { brief } = shown;
        if (brief === undefined) {
            continue;
        }
        let line: string;
        try {
            line = await brief(given(background()), probe().machine);
        } catch (error) {
            refused.push(
                `the page ${shown.id} says nothing, ${said(error)}: it owes the overview and the menu bar one line`,
            );
            continue;
        }
        if (line === '' || line.includes('\n')) {
            refused.push(
                `the page ${shown.id} says ${JSON.stringify(line)}: it owes the overview and the menu bar one line`,
            );
        }
    }
    return refused;
};

const configuring: Refusals = async (e) => {
    const refused: string[] = [];
    const declared = section(e);
    try {
        declared.sound();
    } catch (error) {
        refused.push(said(error));
    }
    for (const key of declared.keys) {
        if (key.summary.endsWith('.') || key.summary.includes('\n')) {
            refused.push(
                `the key ${key.name}: its sentence is a line with no full stop, which the reference page ends`,
            );
        }
    }
    return await Promise.resolve(refused);
};

const granted: Refusals = async (e) => {
    const context = given(background());
    const { machine, reached } = probe();
    for (const handler of bound(e, machine)) {
        await attempt(async () => await handler.invoke(context, '{}'));
    }
    for (const check of e.checks ?? []) {
        await attempt(async () => await check.read(context, machine));
    }
    for (const { plan } of e.keys ?? []) {
        if (plan !== undefined) {
            await attempt(async () => await plan(context, machine, 'null'));
        }
    }
    for (const { brief } of e.pages ?? []) {
        if (brief !== undefined) {
            await attempt(async () => await brief(context, machine));
        }
    }
    for (const job of e.jobs ?? []) {
        await attempt(async () => {
            await job.run(context, machine, new Date(0));
        });
    }
    return reached
        .filter((grant) => !(e.grants ?? []).includes(grant))
        .map((grant) => `it reaches ${grant}, which its grants do not declare`);
};

const concepts: readonly (readonly [name: string, refusals: Refusals])[] = [
    ['the extension: the core can hold it', held],
    ['a call: it says how it is used and how each failure is repaired', called],
    ['a page: the call that answers it destroys nothing', answered],
    [
        'a page of blocks: its presenter answers a sound document of its pattern, for an answer that holds nothing',
        drawn,
    ],
    ['a page of blocks: its presenter refuses what is no document', undrawn],
    ['a key: it refuses a document that is not its own', keyed],
    ['a check: it answers on a machine that answers nothing', checked],
    ['a brief: it says its line on a machine that answers nothing', briefed],
    ['a configuration: every key says what it is for, and a secret has no default', configuring],
    ['a grant: nothing is reached that is not declared', granted],
];

// invariant: a concept of the API each, with the sentences that say how an extension breaks it, none when it holds. A
// part of the core is asked as one.
export function conformances(
    e: Extension,
    core = false,
): readonly (readonly [name: string, refusals: () => Promise<readonly string[]>])[] {
    return concepts.map(([name, refusals]) => {
        const judge = core && refusals === held ? heldInTheCore : refusals;
        return [name, async () => await judge(e)] as const;
    });
}
