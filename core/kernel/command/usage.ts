import { brick, verb } from '../call/call.ts';
import type { Handler, Input, Meta } from '../call/call.ts';
import { exit } from '../failure/failure.ts';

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

// value: whether a named call may leave its name out, then confirmed by the machine's (amendment 150 (b)).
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

export function usage(program: string, meta: Meta): string {
    const positional = meta.inputs.map((one) => argued(one)).join('');
    const flags = meta.inputs.map((one) => flagged(one) + (one.many ? '...' : '')).join('');
    const plan = meta.plans ? ' [--plan]' : '';
    return `${program} ${brick(meta)} ${verb(meta)}${positional}${flags}${plan}${confirming(meta)} [--json]`;
}

function inputHelp(input: Input): string {
    const machine = input.on ? ` <${input.name}>` : '';
    const letter = input.short === '' ? '' : `, -${input.short}`;
    return `  ${written(input)}${machine}${letter}: ${input.help}\n`;
}

function confirmHelp(meta: Meta): string {
    if (namesLeftOut(meta)) {
        return `  --confirm: type <${meta.names}> again to confirm what the call destroys, or <${confirmedBy(meta, true)}> when no <${meta.names}> is named; without it the call lists the loss and stops\n`;
    }
    if (meta.names !== '') {
        return `  --confirm: type <${meta.names}> again to confirm what the call destroys; without it the call lists the loss and stops\n`;
    }
    if (meta.when !== '') {
        return `  --confirm: with --${meta.when} ${meta.word}, type ${meta.word} again to confirm what it opens; without it the call lists what it opens and stops\n`;
    }
    if (meta.word !== '') {
        return `  --confirm: type ${meta.word} again to confirm what the call destroys; without it the call lists the loss and stops\n`;
    }
    if (meta.erases !== '') {
        return `  --yes: confirm what the call changes; without it the call lists the change and stops\n  --confirm: with --${meta.erases}, type <${confirmedBy(meta, true)}> again to confirm what it erases there; --yes does not\n`;
    }
    return meta.confirms
        ? '  --yes: confirm what the call destroys; without it the call lists the loss and stops\n'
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

export function help(program: string, meta: Meta): string {
    const inputs = meta.inputs.map((one) => inputHelp(one)).join('');
    const plan = meta.plans
        ? '  --plan: say the steps it would take and the files it would write, and change nothing\n'
        : '';
    const errors = meta.errors
        .map(
            (mode) =>
                `  ${mode.code} (${mode.type}, exit ${String(exit(mode.type))}): ${mode.when}\n    repair: ${mode.repair}\n`,
        )
        .join('');
    return `${usage(program, meta)}\n\n${meta.summary}\n\nInputs\n${inputs}${plan}${confirmHelp(meta)}${answering(meta)}\nExample\n  ${program} ${meta.example}\n\nErrors\n${errors}`;
}

// value: every command of a program, one a line, after the form they are all typed in.
export function index(program: string, calls: readonly Handler[]): string {
    const listed = calls.map((handler) => {
        const meta = handler.meta();
        return `  ${brick(meta)} ${verb(meta)}: ${meta.summary}\n`;
    });
    return `${program} <brick> <verb> <inputs> [--json] [--help]\n\n${listed.join('')}`;
}
