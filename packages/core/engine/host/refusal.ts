import type { Extension, Grant, Outlined } from '../../extension/extension.ts';
import {
    homeFiles,
    hostFiles,
    keepRunning,
    runAsRoot,
    runOnMachine,
} from '../../extension/extension.ts';
import type { Page } from '../../extension/page.ts';
import { brick } from '../../kernel/call/call.ts';
import { Section } from '../../kernel/configuration/configuration.ts';
import { icons } from '../../kernel/page/icon.ts';
import { holds } from '../../kernel/page/pattern.ts';
import { commandsOf } from './calls.ts';
import { shelved } from './entries.ts';
import { nowhere } from './nowhere.ts';
import { pacedRefusal } from './paced.ts';
import { admin, homeFolders } from './root.ts';

// value: a name a concept of an extension carries: lowercase letters, digits and dashes, a letter first.
export const noun = /^[a-z][a-z0-9-]*$/u;
const display = /^[a-z][a-z0-9]*$/u;

// value: every grant the API knows.
export const grants: readonly Grant[] = [
    runOnMachine,
    hostFiles,
    runAsRoot,
    homeFiles,
    keepRunning,
];

function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: the pages an extension gives or will give, each with the icon and the place the tree lists it under.
export function listed(e: Extension): readonly Outlined[] {
    if (e.outline !== undefined) {
        return e.outline.pages ?? [];
    }
    return (e.pages ?? []).map((shown) => ({
        icon: shown.icon,
        id: shown.id,
        order: shown.order,
        title: shown.title,
    }));
}

// value: what is wrong with where a page is listed: no title, an icon a face does not draw, or no place in the tree.
function misplaced(pages: readonly Outlined[]): string {
    for (const shown of pages) {
        if (shown.title === '') {
            return `the page ${shown.id} says no title: the tree lists a page by its title`;
        }
        if (!icons.includes(shown.icon)) {
            return `the page ${shown.id} says the icon ${JSON.stringify(shown.icon)}, which is none of [${icons.join(' ')}]`;
        }
        if (shown.order < 1) {
            return `the page ${shown.id} says no place in the tree: its order counts from 1`;
        }
    }
    return '';
}

// value: the section of the configuration an extension declares, named after it: the one name a section can have.
export function section(e: Extension): Section {
    return new Section(e.name, e.configuration?.summary ?? '', e.configuration?.fields ?? {});
}

function first(refusals: readonly (() => string)[]): string {
    for (const judged of refusals) {
        const said = judged();
        if (said !== '') {
            return said;
        }
    }
    return '';
}

// value: whether an outline gives anything but names.
function givesMore(e: Extension): boolean {
    const given = [
        e.kinds,
        e.calls,
        e.keys,
        e.pages,
        e.checks,
        e.jobs,
        e.histories,
        e.configuration?.keys,
    ];
    return (
        given.some((one) => (one?.length ?? 0) > 0) || e.opens !== undefined || e.ends !== undefined
    );
}

function ownCall(e: Extension, named: string): boolean {
    const dot = named.indexOf('.');
    return dot !== -1 && named.slice(0, dot) === e.name && noun.test(named.slice(dot + 1));
}

// value: what is wrong with an outline: it gives names alone, each one a name its concept could carry.
function outlinedRefusal(e: Extension): string {
    if (givesMore(e)) {
        return 'it is an outline and gives more than names: an outline holds nothing that runs';
    }
    const o = e.outline ?? {};
    const call = (o.calls ?? []).find((named) => !ownCall(e, named));
    if (call !== undefined) {
        return `the call ${call} is not named ${e.name}.<verb>`;
    }
    const names = [
        ...(o.kinds ?? []),
        ...(o.keys ?? []),
        ...(o.pages ?? []).map((one) => one.id),
        ...(o.checks ?? []),
        ...(o.configuration ?? []),
    ];
    const wrong = names.find((named) => !noun.test(named));
    return wrong === undefined
        ? misplaced(o.pages ?? [])
        : `the name ${JSON.stringify(wrong)} is not lowercase letters, digits and dashes`;
}

function headRefusal(e: Extension): string {
    const summary = e.summary.endsWith('.') ? e.summary.slice(0, -1) : e.summary;
    if (!noun.test(e.name)) {
        return 'its name is not lowercase letters, digits and dashes';
    }
    if (summary === '' || summary === e.summary || summary.includes('. ')) {
        return 'its summary is not one sentence';
    }
    const given = e.grants ?? [];
    const grant = given.find(
        (one, at) => !grants.includes(one) || given.slice(0, at).includes(one),
    );
    if (grant !== undefined) {
        return `the grant ${JSON.stringify(grant)} is unknown, or declared twice`;
    }
    return commandRefusal(e);
}

// invariant: each call is commanded once, by its own noun: the command a call carries and one in `commands` for it
// are two commands of one call, refused.
function commandRefusal(e: Extension): string {
    const all = commandsOf(e);
    const command = all.find((one) => {
        const dot = one.call.indexOf('.');
        return dot === -1 || one.call.slice(0, dot) !== e.name || one.call.slice(dot + 1) === '';
    });
    if (command !== undefined) {
        return `the command ${JSON.stringify(command.call)} is no call named ${e.name}.<verb>: an extension commands its own noun alone`;
    }
    const twice = all.find((one, at) =>
        all.slice(0, at).some((before) => before.call === one.call),
    );
    return twice === undefined ? '' : `the call ${JSON.stringify(twice.call)} is commanded twice`;
}

function callsRefusal(e: Extension): string {
    for (const bound of e.calls ?? []) {
        const meta = bound(nowhere).meta();
        if (brick(meta) !== e.name) {
            return `the call ${meta.name} is not named ${e.name}.<verb>`;
        }
        if (meta.inputs.some((input) => input.name === 'machine' || input.on)) {
            return `the call ${meta.name} reads an input named machine, or the machine it acts on, which the core reads first`;
        }
    }
    return '';
}

function kindsRefusal(e: Extension): string {
    for (const kind of e.kinds ?? []) {
        if (!noun.test(kind.name)) {
            return `the kind ${JSON.stringify(kind.name)} has no name or no schema`;
        }
        try {
            shelved(kind);
        } catch (error) {
            return `the kind ${kind.name} ships an entry it does not accept: ${wordsOf(error)}`;
        }
    }
    return '';
}

function keysRefusal(e: Extension): string {
    const runs = (e.grants ?? []).includes(runOnMachine);
    for (const key of e.keys ?? []) {
        if (!noun.test(key.name) || key.plan === undefined) {
            return `the key ${JSON.stringify(key.name)} has no name or no plan`;
        }
        if (!runs) {
            return `the key ${key.name} needs the grant ${runOnMachine}: its steps run on the machine`;
        }
    }
    return '';
}

// value: what is wrong with the body of a page: its author, one of blocks and code, and the file code names.
function bodyRefusal(shown: Page): string {
    const code = shown.code ?? '';
    if (shown.blocks !== undefined && code !== '') {
        return `the page ${shown.id} is blocks and code together: its body has one author`;
    }
    if (shown.blocks === undefined && code === '') {
        return `the page ${shown.id} is neither blocks nor code: nothing draws its body`;
    }
    if (shown.every !== undefined && shown.blocks === undefined) {
        return `the page ${shown.id} is read over every machine and is no page of blocks: only a presenter folds the rows`;
    }
    return code !== '' && !display.test(code)
        ? `the page ${shown.id} is drawn by the code ${JSON.stringify(code)}, which is no name of a file of \`display/\``
        : '';
}

// invariant: a page of an extension offers the calls of its extension alone; the acts of a part of the core are judged
// over every part it is composed with.
function pageRefusal(calls: readonly string[], shown: Page, core: boolean): string {
    if (!noun.test(shown.id) || shown.title === '') {
        return `the page ${JSON.stringify(shown.id)} has no id or no title`;
    }
    if (holds(shown.pattern).length === 0) {
        return `the page ${shown.id} is laid out in ${JSON.stringify(shown.pattern)}, which is none of the six patterns`;
    }
    if (!calls.includes(shown.answers)) {
        return `the page ${shown.id} is answered by ${JSON.stringify(shown.answers)}, which is no call of the extension`;
    }
    const body = bodyRefusal(shown);
    if (body !== '') {
        return body;
    }
    const act = (shown.acts ?? []).find((one) => !core && !calls.includes(one));
    return act === undefined
        ? ''
        : `the page ${shown.id} offers the act ${JSON.stringify(act)}, which is no call of the extension`;
}

function namedRefusal(e: Extension): string {
    const check = (e.checks ?? []).find((one) => !noun.test(one.name));
    if (check !== undefined) {
        return `the check ${JSON.stringify(check.name)} has no name or no read`;
    }
    const job = (e.jobs ?? []).find((one) => !noun.test(one.name));
    return job === undefined
        ? pacedRefusal(e)
        : `the job ${JSON.stringify(job.name)} has no name or nothing to run`;
}

function historiesRefusal(e: Extension): string {
    const histories = e.histories ?? [];
    for (const [at, history] of histories.entries()) {
        if (!noun.test(history.name) || history.keeps < 1) {
            return `the history ${JSON.stringify(history.name)} has no name, or keeps nothing`;
        }
        if (history.description.trim() === '' || history.description.includes('\n')) {
            return `the history ${history.name} has no description of one line`;
        }
        if (histories.slice(0, at).some((other) => other.name === history.name)) {
            return `the history ${history.name} is declared twice`;
        }
    }
    return '';
}

function configurationRefusal(e: Extension): string {
    try {
        section(e).sound();
    } catch (error) {
        return `its configuration: ${wordsOf(error)}`;
    }
    const key = (e.configuration?.keys ?? []).find((one) => !noun.test(one.name));
    return key === undefined
        ? ''
        : `the configuration key ${JSON.stringify(key.name)} is not lowercase letters, digits and dashes`;
}

// value: what is wrong with one extension alone, or with one part of the core, in the order Go judges it; empty when
// the core can hold it.
export function refusal(e: Extension, core = false): string {
    const early = first([() => headRefusal(e), () => admin(e), () => homeFolders(e)]);
    if (early !== '' || e.outline !== undefined) {
        return early === '' ? outlinedRefusal(e) : early;
    }
    const calls = (e.calls ?? []).map((bound) => bound(nowhere).meta().name);
    return first([
        () => callsRefusal(e),
        () => kindsRefusal(e),
        () => keysRefusal(e),
        ...(e.pages ?? []).map((shown) => () => pageRefusal(calls, shown, core)),
        () => misplaced(listed(e)),
        () => namedRefusal(e),
        () => historiesRefusal(e),
        () => configurationRefusal(e),
    ]);
}
