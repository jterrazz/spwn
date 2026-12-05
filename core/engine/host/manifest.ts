import { selectorOf } from '../../extension/adapter.ts';
import type { Command, Input } from '../../extension/command.ts';
import { api } from '../../extension/extension.ts';
import type { Extension } from '../../extension/extension.ts';
import type { Step } from '../../extension/vocabulary.ts';
import { commandsOf, nowhere } from './calls.ts';

// value: whether an extension is written, or is the names of what it will give.
export function status(e: Extension): string {
    return e.outline === undefined ? 'living' : 'outline';
}

function single(text: string): string {
    return `'${text.replaceAll("'", "''")}'`;
}

function list(name: string, all: readonly string[]): string {
    return all.length === 0 ? '' : `${name}:\n${all.map((item) => `    - ${item}\n`).join('')}`;
}

function marks(indent: string, set: readonly (readonly [string, boolean | undefined])[]): string {
    return set
        .filter(([, on]) => on === true)
        .map(([name]) => `${indent}${name}: true\n`)
        .join('');
}

// value: the lines of an input's fields that hold a word, each said when it is not empty.
function worded(indent: string, set: readonly (readonly [string, string | undefined])[]): string {
    return set
        .filter(([, value]) => (value ?? '') !== '')
        .map(([name, value]) => `${indent}${name}: ${value ?? ''}\n`)
        .join('');
}

// value: a list of an input's field, said under its name when it holds one item at least.
function items(
    name: string,
    listed: readonly string[] | undefined,
    item: (one: string) => string,
): string {
    const all = listed ?? [];
    return all.length === 0
        ? ''
        : `            ${name}:\n${all.map((one) => `                - ${item(one)}\n`).join('')}`;
}

function input(one: Input): string {
    return [
        `          - name: ${one.name}\n            as: ${one.as}\n`,
        worded('            ', [
            ['of', one.of],
            ['takes', one.takes],
            ['grammar', one.grammar],
        ]),
        items('among', one.among, (word) => `'${word}'`),
        marks('            ', [
            ['required', one.required],
            ['many', one.many],
            ['owed', one.owed],
            ['subject', one.subject],
        ]),
        worded('            ', [
            ['default', (one.default ?? '') === '' ? '' : single(one.default ?? '')],
        ]),
        items('without', one.without, (other) => other),
        worded('            ', [['shape', one.shape]]),
    ].join('');
}

function refuses(one: Command): string {
    if (one.refuses.length === 0) {
        return '      refuses: []\n';
    }
    return `      refuses:\n${one.refuses.map((code) => `          - ${code}\n`).join('')}`;
}

function command(one: Command, far: boolean): string {
    const asks =
        one.question === undefined
            ? ''
            : `      question:\n${(['title', 'detail', 'loses'] as const).map((word) => `          ${word}: ${single(one.question?.[word] ?? '')}\n`).join('')}`;
    const inputs = one.inputs ?? [];
    return [
        `    - call: ${one.call}\n      on: ${one.on}\n`,
        marks('      ', [
            ['bare', one.bare],
            ['far', far],
            ['plans', one.plans],
            ['confirms', one.confirms],
            ['names', one.names],
            ['fans', one.fans],
            ['watches', one.watches],
            ['terminal', one.terminal],
            ['owed', one.owed],
        ]),
        inputs.length === 0 ? '' : `      inputs:\n${inputs.map(input).join('')}`,
        refuses(one),
        asks,
    ].join('');
}

// invariant: a command is far when it says so or when the declaration of its call does, as the host composes it
// (`calls.ts`, `metaOf`): the manifest says what the program does, never less.
function commands(e: Extension): string {
    const all = commandsOf(e);
    const declared = (e.calls ?? []).map((bound) => bound(nowhere).meta());
    const far = (one: Command): boolean =>
        one.far === true || declared.some((meta) => meta.name === one.call && meta.far);
    return all.length === 0
        ? ''
        : `commands:\n${all.map((one) => command(one, far(one))).join('')}`;
}

// value: a word of a run, bare where a shell reads one word, else quoted, so `rm 'a b'` is no `rm a b`.
function wordOf(word: string): string {
    return /^[\w%+,./:=@-]+$/u.test(word) ? word : JSON.stringify(word);
}

function stepsOf(name: string, steps: readonly Step[]): string {
    return steps.length === 0
        ? ''
        : `      ${name}:\n${steps.map((one) => `          - ${single(`${one.does()}: ${one.run().map(wordOf).join(' ')}`)}\n`).join('')}`;
}

// value: what the extension reaches, as the owner reads it: its grants, each plan of admin steps with the words and the
// run of each step, and the folders of the home it reads and removes files of.
function reach(e: Extension): string {
    const admin = e.admin ?? [];
    return [
        list('grants', e.grants ?? []),
        admin.length === 0 ? '' : 'admin:\n',
        ...admin.map(
            (plan) =>
                `    - plan: ${plan.name}\n${stepsOf('does', plan.does)}${stepsOf('undo', plan.undo ?? [])}`,
        ),
        list('home', e.home ?? []),
    ].join('');
}

function outlined(e: Extension): string {
    const o = e.outline ?? {};
    const pages = o.pages ?? [];
    const awaits = o.awaits ?? [];
    return [
        reach(e),
        list('kinds', o.kinds ?? []),
        list('calls', o.calls ?? []),
        commands(e),
        list('keys', o.keys ?? []),
        pages.length === 0 ? '' : 'pages:\n',
        ...pages.map(
            (shown) =>
                `    - id: ${shown.id}\n      title: ${single(shown.title)}\n      icon: ${shown.icon}\n      order: ${String(shown.order)}\n`,
        ),
        list('checks', o.checks ?? []),
        list('configuration', o.configuration ?? []),
        awaits.length === 0 ? '' : 'awaits:\n',
        ...awaits.map((awaited) => `    - ${single(awaited)}\n`),
    ].join('');
}

function living(e: Extension): string {
    const pages = e.pages ?? [];
    return [
        reach(e),
        list(
            'kinds',
            (e.kinds ?? []).map((one) => one.name),
        ),
        list(
            'calls',
            (e.calls ?? []).map((bound) => bound(nowhere).meta().name),
        ),
        commands(e),
        list(
            'keys',
            (e.keys ?? []).map((one) => one.name),
        ),
        pages.length === 0 ? '' : 'pages:\n',
        ...pages.map(
            (shown) =>
                `    - id: ${shown.id}\n      title: ${single(shown.title)}\n      icon: ${shown.icon}\n      order: ${String(shown.order)}\n      pattern: ${shown.pattern}\n      call: ${shown.answers}\n${
                    (shown.code ?? '') === ''
                        ? '      blocks: true\n'
                        : `      code: ${shown.code ?? ''}\n`
                }${shown.brief === undefined ? '' : '      brief: true\n'}`,
        ),
        list(
            'checks',
            (e.checks ?? []).map((one) => one.name),
        ),
        list(
            'jobs',
            (e.jobs ?? []).map((one) => one.name),
        ),
        list(
            'histories',
            (e.histories ?? []).map((one) => one.name),
        ),
        list(
            'configuration',
            (e.configuration?.keys ?? []).map((one) => one.name),
        ),
    ].join('');
}

// value: the parts an extension adapts, each by its name with the selectors of its adapters, `<system>` or
// `<system>.<role>`, and marked optional when it is (plan amendment 159): the data of where it applies.
function adapters(e: Extension): string {
    const parts = e.adapters ?? [];
    return parts.length === 0
        ? ''
        : `adapters:\n${parts
              .map((part) => {
                  const by = `[${part.by.map((one) => selectorOf(one.on)).join(', ')}]`;
                  return `    ${part.name}: ${part.optional === true ? `{ optional: true, by: ${by} }` : by}\n`;
              })
              .join('')}`;
}

// value: the `extension.yaml` of an extension: what a store lists without running it, written from the value and
// never by hand. An absent list is an absent contribution.
export function manifest(e: Extension): string {
    const head = [
        `extension: ${e.name}\nsummary: ${single(e.summary)}\napi: ${String(api)}\nstatus: ${status(e)}\n`,
        e.space === undefined ? '' : `space: ${e.space}\n`,
        e.opt === true ? 'opt: true\n' : '',
        adapters(e),
    ].join('');
    return head + (e.outline === undefined ? living(e) : outlined(e));
}
