import type { Extension, Grant, Outlined } from '../../extension/extension.ts';
import { homeFiles, hostFiles, runAsRoot, runOnMachine } from '../../extension/extension.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { brick } from '../../kernel/call/call.ts';
import { Section } from '../../kernel/configuration/configuration.ts';
import type { FailureError } from '../../kernel/failure/failure.ts';
import { icons } from '../../kernel/page/icon.ts';
import { holds } from '../../kernel/page/pattern.ts';
import { nowhere } from './calls.ts';
import { shelved } from './entries.ts';
import { refused } from './modes.ts';
import { admin, homeFolders } from './root.ts';

export { beside, held, refused as refusedOf } from './beside.ts';
export { calls, machine } from './calls.ts';
export type { Here, Open } from './calls.ts';
export { entries } from './entries.ts';
export { notGranted, noMachine, refused, released, unreachable } from './modes.ts';
export { every, offers, reads } from './pages.ts';
export { admin, hold, homeFolders, plan, root } from './root.ts';
export { keeps, scoped } from './scoped.ts';

const noun = /^[a-z][a-z0-9-]*$/u;
const display = /^[a-z][a-z0-9]*$/u;

// value: every grant the API knows.
export const grants: readonly Grant[] = [runOnMachine, hostFiles, runAsRoot, homeFiles];

// value: the keys of the configuration an extension declares, or will.
function configured(e: Extension): readonly string[] {
    if (e.outline !== undefined) {
        return e.outline.configuration ?? [];
    }
    return (e.configuration?.keys ?? []).map((key) => key.name);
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

// value: every noun an extension gives the program, each said with its concept.
export function nouns(e: Extension): readonly string[] {
    const outlined = e.outline === undefined
        ? []
        : [
              ...(e.outline.kinds ?? []).map((one) => `the kind ${one}`),
              ...(e.outline.keys ?? []).map((one) => `the key ${one}`),
              ...(e.outline.pages ?? []).map((one) => `the page ${one.id}`),
          ].toSorted();
    return [
        `the name ${e.name}`,
        ...outlined,
        ...(e.kinds ?? []).map((one) => `the kind ${one.name}`),
        ...(e.keys ?? []).map((one) => `the key ${one.name}`),
        ...(e.pages ?? []).map((one) => `the page ${one.id}`),
    ];
}

// value: what is wrong with an outline: it gives names alone, each one a name its concept could carry.
function outlinedRefusal(e: Extension): string {
    const given = [e.kinds, e.calls, e.keys, e.pages, e.checks, e.jobs, e.histories, e.configuration?.keys];
    if (given.some((one) => (one?.length ?? 0) > 0) || e.opens !== undefined || e.ends !== undefined) {
        return 'it is an outline and gives more than names: an outline holds nothing that runs';
    }
    const o = e.outline ?? {};
    const call = (o.calls ?? []).find((named) => {
        const dot = named.indexOf('.');
        return (dot < 0 ? named : named.slice(0, dot)) !== e.name || !noun.test(dot < 0 ? '' : named.slice(dot + 1));
    });
    if (call !== undefined) {
        return `the call ${call} is not named ${e.name}.<verb>`;
    }
    const names = [...(o.kinds ?? []), ...(o.keys ?? []), ...(o.pages ?? []).map((one) => one.id), ...(o.checks ?? []), ...(o.configuration ?? [])];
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
    const grant = given.find((one, at) => !grants.includes(one) || given.slice(0, at).includes(one));
    if (grant !== undefined) {
        return `the grant ${JSON.stringify(grant)} is unknown, or declared twice`;
    }
    const command = (e.commands ?? []).find((one) => {
        const dot = one.call.indexOf('.');
        return dot < 0 || one.call.slice(0, dot) !== e.name || one.call.slice(dot + 1) === '';
    });
    return command === undefined
        ? ''
        : `the command ${JSON.stringify(command.call)} is no call named ${e.name}.<verb>: an extension commands its own noun alone`;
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
            return `the kind ${kind.name} ships an entry it does not accept: ${error instanceof Error ? error.message : String(error)}`;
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

function pageRefusal(e: Extension, calls: readonly string[], shown: NonNullable<Extension['pages']>[number]): string {
    const checks: readonly (readonly [boolean, string])[] = [
        [!noun.test(shown.id) || shown.title === '', `the page ${JSON.stringify(shown.id)} has no id or no title`],
        [holds(shown.pattern).length === 0, `the page ${shown.id} is laid out in ${JSON.stringify(shown.pattern)}, which is none of the six patterns`],
        [!calls.includes(shown.answers), `the page ${shown.id} is answered by ${JSON.stringify(shown.answers)}, which is no call of the extension`],
        [shown.blocks !== undefined && (shown.code ?? '') !== '', `the page ${shown.id} is blocks and code together: its body has one author`],
        [shown.blocks === undefined && (shown.code ?? '') === '', `the page ${shown.id} is neither blocks nor code: nothing draws its body`],
        [shown.every !== undefined && shown.blocks === undefined, `the page ${shown.id} is read over every machine and is no page of blocks: only a presenter folds the rows`],
        [(shown.code ?? '') !== '' && !display.test(shown.code ?? ''), `the page ${shown.id} is drawn by the code ${JSON.stringify(shown.code)}, which is no name of a file of \`display/\``],
    ];
    const found = checks.find(([wrong]) => wrong);
    if (found !== undefined) {
        return found[1];
    }
    const act = (shown.acts ?? []).find((one) => e.space !== undefined && !calls.includes(one));
    return act === undefined ? '' : `the page ${shown.id} offers the act ${JSON.stringify(act)}, which is no call of the extension`;
}

function restRefusal(e: Extension): string {
    const check = (e.checks ?? []).find((one) => !noun.test(one.name));
    if (check !== undefined) {
        return `the check ${JSON.stringify(check.name)} has no name or no read`;
    }
    const job = (e.jobs ?? []).find((one) => !noun.test(one.name));
    if (job !== undefined) {
        return `the job ${JSON.stringify(job.name)} has no name or nothing to run`;
    }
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
    try {
        section(e).sound();
    } catch (error) {
        return `its configuration: ${error instanceof Error ? error.message : String(error)}`;
    }
    const key = (e.configuration?.keys ?? []).find((one) => !noun.test(one.name));
    return key === undefined ? '' : `the configuration key ${JSON.stringify(key.name)} is not lowercase letters, digits and dashes`;
}

function refusal(e: Extension): string {
    const early = headRefusal(e) || admin(e) || homeFolders(e);
    if (early !== '') {
        return early;
    }
    if (e.outline !== undefined) {
        return outlinedRefusal(e);
    }
    const calls = (e.calls ?? []).map((bound) => bound(nowhere).meta().name);
    return (
        callsRefusal(e) ||
        kindsRefusal(e) ||
        keysRefusal(e) ||
        (e.pages ?? []).map((shown) => pageRefusal(e, calls, shown)).find((said) => said !== '') ||
        misplaced(listed(e)) ||
        restRefusal(e)
    );
}

// invariant: a part of the core declares as an act a call named `<brick>.<verb>`, its own or another brick's of the
// core, never an extension's: an extension's call is offered by the extension's pages alone.
function coreActs(parts: readonly Extension[]): string {
    const spaced = new Set(parts.filter((e) => e.space !== undefined).map((e) => e.name));
    for (const e of parts.filter((one) => one.space === undefined)) {
        for (const shown of e.pages ?? []) {
            for (const act of shown.acts ?? []) {
                const dot = act.indexOf('.');
                const named = dot >= 0 ? act.slice(0, dot) : act;
                if (dot < 0 || !noun.test(named) || act.slice(dot + 1) === '') {
                    return `${e.name}: the page ${shown.id} offers the act ${JSON.stringify(act)}, which is no call named <brick>.<verb>`;
                }
                if (spaced.has(named)) {
                    return `${e.name}: the page ${shown.id} offers the act ${JSON.stringify(act)}, the call of the extension ${named}: a part of the core declares the calls of the core alone`;
                }
            }
        }
    }
    return '';
}

// invariant: an act a part of the core declares is a call the program answers, its own or another brick's: a part
// alone does not know the bricks beside it, so this is held once every call of the program is composed.
export function unanswered(parts: readonly Extension[], answering: readonly Handler[]): string {
    for (const e of parts.filter((one) => one.space === undefined)) {
        for (const shown of e.pages ?? []) {
            const act = (shown.acts ?? []).find((one) => !answering.some((handler) => handler.meta().name === one));
            if (act !== undefined) {
                return `${e.name}: the page ${shown.id} offers the act ${JSON.stringify(act)}, which no brick of the program answers`;
            }
        }
    }
    return '';
}

// invariant: each extension is judged whole, then its nouns and its pages' places against the ones before it, in the
// order the program lists them; then the acts of the parts of the core, then the configuration keys.
function placed(extensions: readonly Extension[]): string {
    const owners = new Map<string, string>();
    const places = new Map<string, string>();
    for (const e of extensions) {
        const wrong = refusal(e);
        if (wrong !== '') {
            return `${e.name}: ${wrong}`;
        }
        for (const claimed of nouns(e)) {
            const other = owners.get(claimed);
            if (other !== undefined) {
                return `${e.name}: ${claimed} is already given by ${other}`;
            }
            owners.set(claimed, e.name);
        }
        for (const shown of listed(e)) {
            const at = `${e.space ?? ''}/${String(shown.order)}`;
            const other = places.get(at);
            if (other !== undefined) {
                return `${e.name}: the page ${shown.id} is placed at ${String(shown.order)}, as the page ${other}: two pages of one space never tie`;
            }
            places.set(at, `${shown.id} of ${e.name}`);
        }
    }
    const acts = coreActs(extensions);
    if (acts !== '') {
        return acts;
    }
    for (const e of extensions) {
        const key = configured(e).find((one) => owners.has(`the key ${one}`));
        if (key !== undefined) {
            return `${e.name}: the configuration key ${key} has the name of the key ${key} given by ${owners.get(`the key ${key}`) ?? ''}: how the program runs is not what a machine should be`;
        }
    }
    return '';
}

// invariant: the program is composed only of extensions the core can hold: every refusal is made here, once, before
// any call runs, and names the extension and the declaration at fault.
export function validate(...extensions: readonly Extension[]): FailureError | undefined {
    const wrong = placed(extensions);
    return wrong === '' ? undefined : refused.of(wrong);
}
