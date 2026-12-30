import type { Extension } from '../../extension/extension.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { FailureError } from '../../kernel/failure/failure.ts';
import { refused } from './modes.ts';
import { listed, noun, refusal } from './refusal.ts';

export { calls } from './calls.ts';
export type { Open } from './calls.ts';
export type { Fans } from './fanned.ts';
export type { Here } from './named.ts';
export { entries } from './entries.ts';
export { claimed, home, homeless } from './home.ts';
export type { Held } from './home.ts';
export { manifest, status } from './manifest.ts';
export { lent } from './lent.ts';
export { badSwitches, noMachine, notGranted, refused, unreachable } from './modes.ts';
export { every, offers, reads } from './pages.ts';
export { grants, listed, section } from './refusal.ts';
export { hold, plan, root } from './root.ts';
export { keeps, scoped } from './scoped.ts';
export { machine } from './selector.ts';

// value: the keys of the configuration an extension declares, or will.
function configured(e: Extension): readonly string[] {
    if (e.outline !== undefined) {
        return e.outline.configuration ?? [];
    }
    return (e.configuration?.keys ?? []).map((key) => key.name);
}

// value: every noun an extension gives the program, each said with its concept.
export function nouns(e: Extension): readonly string[] {
    const outlined =
        e.outline === undefined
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

// invariant: a part of the core declares as an act a call named `<brick>.<verb>`, its own or another brick's of the
// core, never an extension's: an extension's call is offered by the extension's pages alone.
function coreActs(core: readonly Extension[], extensions: readonly Extension[]): string {
    const given = new Set(extensions.map((e) => e.name));
    for (const e of core) {
        for (const shown of e.pages ?? []) {
            for (const act of shown.acts ?? []) {
                const dot = act.indexOf('.');
                const named = dot === -1 ? act : act.slice(0, dot);
                if (dot === -1 || !noun.test(named) || act.slice(dot + 1) === '') {
                    return `${e.name}: the page ${shown.id} offers the act ${JSON.stringify(act)}, which is no call named <brick>.<verb>`;
                }
                if (given.has(named)) {
                    return `${e.name}: the page ${shown.id} offers the act ${JSON.stringify(act)}, the call of the extension ${named}: a part of the core declares the calls of the core alone`;
                }
            }
        }
    }
    return '';
}

// invariant: an act a part of the core declares is a call the program answers, its own or another brick's: a part
// alone does not know the bricks beside it, so this is held once every call of the program is composed.
export function unanswered(core: readonly Extension[], answering: readonly Handler[]): string {
    for (const e of core) {
        for (const shown of e.pages ?? []) {
            const act = (shown.acts ?? []).find(
                (one) => !answering.some((handler) => handler.meta().name === one),
            );
            if (act !== undefined) {
                return `${e.name}: the page ${shown.id} offers the act ${JSON.stringify(act)}, which no brick of the program answers`;
            }
        }
    }
    return '';
}

// value: the first noun or place an extension claims that one before it already holds, said; the claims recorded.
function claims(e: Extension, owners: Map<string, string>, places: Map<number, string>): string {
    for (const claimed of nouns(e)) {
        const other = owners.get(claimed);
        if (other !== undefined) {
            return `${e.name}: ${claimed} is already given by ${other}`;
        }
        owners.set(claimed, e.name);
    }
    for (const shown of listed(e)) {
        const other = places.get(shown.order);
        if (other !== undefined) {
            return `${e.name}: the page ${shown.id} is placed at ${String(shown.order)}, as the page ${other}: their places never tie`;
        }
        places.set(shown.order, `${shown.id} of ${e.name}`);
    }
    return '';
}

// invariant: each part is judged whole, the core's first, then its nouns and its pages' places against the ones before it, in the
// order the program lists them; then the acts of the parts of the core, then the configuration keys.
function placed(core: readonly Extension[], extensions: readonly Extension[]): string {
    const parts = [...core, ...extensions];
    const owners = new Map<string, string>();
    const places = { core: new Map<number, string>(), extensions: new Map<number, string>() };
    for (const [at, e] of parts.entries()) {
        const own = at < core.length;
        const wrong = refusal(e, own);
        const claimed =
            wrong === ''
                ? claims(e, owners, own ? places.core : places.extensions)
                : `${e.name}: ${wrong}`;
        if (claimed !== '') {
            return claimed;
        }
    }
    const acts = coreActs(core, extensions);
    if (acts !== '') {
        return acts;
    }
    for (const e of parts) {
        const key = configured(e).find((one) => owners.has(`the key ${one}`));
        if (key !== undefined) {
            return `${e.name}: the configuration key ${key} has the name of the key ${key} given by ${owners.get(`the key ${key}`) ?? ''}: how the program runs is not what a machine should be`;
        }
    }
    return '';
}

// invariant: the program is composed only of parts the core can hold, its own and the extensions: every refusal is made here, once, before
// any call runs, and names the extension and the declaration at fault.
export function composes(
    core: readonly Extension[],
    extensions: readonly Extension[],
): FailureError | undefined {
    const wrong = placed(core, extensions);
    return wrong === '' ? undefined : refused.of(wrong);
}

// value: why the core cannot hold these extensions beside no part of its own, none when it can.
export function validate(...extensions: readonly Extension[]): FailureError | undefined {
    return composes([], extensions);
}
