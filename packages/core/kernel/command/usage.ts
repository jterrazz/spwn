import { brick, told, verb } from '../call/call.ts';
import type { Handler, Input, Meta } from '../call/call.ts';
import { exit } from '../failure/failure.ts';
import { typed as filled } from '../program/typed.ts';

// value: the flag that names the machine a command acts on, `--on <machine>`.
export const on = 'on';

// value: the input whose value is typed again after `--confirm`: the argument a named call destroys, or the machine a
// call acts on once its erasing switch is given, as `--on` wrote it.
export function confirmedBy(meta: Meta, erases: boolean): string {
    if (!erases) {
        return meta.names;
    }
    return meta.inputs.find((one) => one.on)?.name ?? on;
}

// value: whether a named call may leave its name out, then confirmed by the machine's.
export function namesLeftOut(meta: Meta): boolean {
    return meta.names !== '' && meta.inputs.some((one) => one.name === meta.names && one.optional);
}

// value: the name typed after `--confirm` of a named call, as its usage writes it: its argument, or, when it may leave
// it out, that argument or the machine.
function namedBy(meta: Meta): string {
    return namesLeftOut(meta)
        ? `<${meta.names}> | <${confirmedBy(meta, true)}>`
        : `<${meta.names}>`;
}

// value: an input as it is typed: an argument between angle brackets, the words with three dots after their name, and
// a flag or a switch by its name after two dashes.
export function written(input: Input): string {
    if (input.on) {
        return `--${on}`;
    }
    if (input.rest) {
        return `<${input.name}...>`;
    }
    return input.argument ? `<${input.name}>` : `--${input.name}`;
}

function argued(input: Input): string {
    if (input.on) {
        return '';
    }
    if (input.optional) {
        return ` [${written(input)}]`;
    }
    return input.argument ? ` ${written(input)}` : '';
}

// value: whether a machine confirms this named call by the mark it was shown and a yes, where a person types the name.
export function confirmedByMark(meta: Meta): boolean {
    return typeof meta.scope === 'object' && meta.scope.marked !== undefined && meta.names !== '';
}

function flagged(input: Input): string {
    if (input.on) {
        return ` [--${on} <${input.name}>]`;
    }
    const letter = input.short === '' ? '' : `|-${input.short}`;
    if (input.switch) {
        return ` [--${input.name}${letter}]`;
    }
    return input.argument ? '' : ` [--${input.name}${letter} <${input.name}>]`;
}

function confirming(meta: Meta): string {
    if (meta.names !== '') {
        return ` [--confirm ${namedBy(meta)}]`;
    }
    if (meta.word !== '') {
        return ` [--confirm ${meta.word}]`;
    }
    if (meta.erases !== '') {
        return ` [--yes | --${meta.erases} --confirm <${confirmedBy(meta, true)}>]`;
    }
    return meta.confirms ? ' [--yes]' : '';
}

// value: the words a command is typed by when its call has no shorter form: its noun, then its verb.
export function typedOf(meta: Meta): string {
    return `${brick(meta)} ${verb(meta)}`;
}

export function usage(program: string, meta: Meta, typed = typedOf(meta)): string {
    const inputs = told(meta.inputs);
    const positional = inputs.map((one) => argued(one)).join('');
    const flags = inputs
        .map((one) => flagged(one) + (one.many && !one.rest ? '...' : ''))
        .join('')
        .replace(' [--seen <seen>]', confirmedByMark(meta) ? ' [--seen <seen> [--yes]]' : '$&');
    const plan = meta.plans ? ' [--plan]' : '';
    return `${program} ${typed}${positional}${flags}${plan}${confirming(meta)} [--json]`;
}

// value: an option the command does not read, named before its usage.
export function strayOption(option: string, form: string): string {
    return `${option} is not an option here. Usage: ${form}`;
}

// value: what is wrong with an option that ends the words: one the usage names lacks its value.
export function endingOption(option: string, form: string): string {
    const known = form.split(/[\s[\]|]+/u).includes(option);
    return known ? `${option} needs a value. Usage: ${form}` : strayOption(option, form);
}

function inputHelp(program: string, input: Input): string {
    const machine = input.on ? ` <${input.name}>` : '';
    const letter = input.short === '' ? '' : `, -${input.short}`;
    return `  ${written(input)}${machine}${letter}: ${filled(input.help, program)}\n`;
}

function confirmHelp(program: string, meta: Meta): string {
    if (meta.confirmationHelp !== undefined) {
        return `  --confirm: ${filled(meta.confirmationHelp, program)}\n`;
    }
    if (meta.yesFor !== undefined) {
        return `  --yes: required only for ${meta.yesFor.join(' or ')}. Without it, the call shows what it would do and stops\n`;
    }
    if (namesLeftOut(meta)) {
        return `  --confirm: type <${meta.names}> again to confirm what the call does, or <${confirmedBy(meta, true)}> when no <${meta.names}> is named; without it the call says what it would do and stops\n`;
    }
    if (meta.names !== '') {
        const marked = confirmedByMark(meta)
            ? '  --yes: only after --seen, and only typed in a machine, which confirms by that mark and never by the name\n'
            : '';
        return `  --confirm: type <${meta.names}> again to confirm what the call does; without it the call says what it would do and stops\n${marked}`;
    }
    if (meta.when !== '') {
        return `  --confirm: with --${meta.when} ${meta.word}, type ${meta.word} again to confirm what it opens; without it the call lists what it opens and stops\n`;
    }
    if (meta.word !== '') {
        return `  --confirm: type ${meta.word} again to confirm what the call does; without it the call says what it would do and stops\n`;
    }
    if (meta.erases !== '') {
        return `  --yes: confirm what the call changes; without it the call lists the change and stops\n  --confirm: with --${meta.erases}, type <${confirmedBy(meta, true)}> again to confirm what it erases there; --yes does not\n`;
    }
    return meta.confirms
        ? '  --yes: confirm what the call does; without it the call says what it would do and stops\n'
        : '';
}

function answering(meta: Meta): string {
    const watch = meta.watch
        ? '\nIt keeps answering: the whole document again each time it changes, until it is interrupted.\n'
        : '';
    const follows = meta.follows
        ? '\nWhen it follows, it keeps answering: each new part as it comes, until it is interrupted.\n'
        : '';
    return watch + follows;
}

// value: the errors the help of a command lists: its own, and never those of the reach every command that acts on a
// machine shares, which its `--on` line already says.
const shared = 'extension.';

// invariant: the help of a command says its usage, what it does, its inputs, an example typed as its usage types it,
// and the errors a person meets running it; a heading with nothing under it is left out. The commands its sentences
// show are the ones of the program that says it.
export function help(program: string, meta: Meta, typed = typedOf(meta)): string {
    const inputs = told(meta.inputs)
        .map((one) => inputHelp(program, one))
        .join('');
    const plan = meta.plans
        ? '  --plan: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new\n'
        : '';
    const errors = meta.errors
        .filter((mode) => !mode.code.startsWith(shared))
        .map(
            (mode) =>
                `  ${mode.code} (${mode.type}, exit ${String(exit(mode.type))}): ${mode.when}\n    repair: ${mode.repair}\n`,
        )
        .join('');
    const read = `${inputs}${plan}${confirmHelp(program, meta)}`;
    const example = meta.example.startsWith(typedOf(meta))
        ? `${typed}${meta.example.slice(typedOf(meta).length)}`
        : meta.example;
    return `${usage(program, meta, typed)}\n\n${filled(meta.summary, program)}\n${read === '' ? '' : `\nInputs\n${read}`}${answering(meta)}\nExample\n  ${program} ${example}\n${errors === '' ? '' : `\nErrors\n${errors}`}`;
}

// value: every command of a program a person types, one a line, by the words it is typed with, after the form they
// are all typed in.
export function index(
    program: string,
    calls: readonly Handler[],
    typed: (meta: Meta) => string = typedOf,
    form = '<brick> <verb>',
): string {
    const listed = calls.map((handler) => {
        const meta = handler.meta();
        return `  ${typed(meta)}: ${filled(meta.summary, program)}\n`;
    });
    return `${program} ${form} <inputs> [--json] [--help]\n\n${listed.join('')}`;
}
