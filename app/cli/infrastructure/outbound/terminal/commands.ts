import type { Extension } from '@spwn/core/extension';
import { told } from '@spwn/core/kernel/call/call';
import type { Program } from '@spwn/core/kernel/command/command';
import { written } from '@spwn/core/kernel/command/usage';

import type { Typed } from '../../../application/gateway/terminal.ts';
import { entries, text } from './messages.ts';

function yes(entry: unknown, key: string): boolean {
    return typeof entry === 'object' && entry !== null && Reflect.get(entry, key) === true;
}

// value: the bare nouns the extensions declare: the noun of each call whose command is declared `bare`, written or
// owed, is that call.
export function bare(extensions: readonly Extension[]): Readonly<Record<string, string>> {
    const nouns: Record<string, string> = {};
    for (const extension of extensions) {
        const declared = [
            ...(extension.calls ?? []).flatMap((call) =>
                call.command === undefined ? [] : [call.command],
            ),
            ...(extension.commands ?? []),
        ];
        for (const command of declared) {
            const [noun = ''] = command.call.split('.', 1);
            if (command.bare === true && noun !== '') {
                nouns[noun] = command.call;
            }
        }
    }
    return nouns;
}

// value: what the command line reads of its list of commands, `commands.yaml`: the commands whose call has another
// name, by their words, a bare noun among them, which is the call of the command declared `bare`; the bare nouns the
// extensions declare, handed in; the commands declared `closed`, which answer with Spwn closed; and the words of the
// exceptions, each the one way its call is typed.
export function commands(
    declared: unknown,
    nouns: Readonly<Record<string, string>>,
): readonly [
    excepted: Readonly<Record<string, string>>,
    closed: readonly string[],
    alone: ReadonlySet<string>,
] {
    const excepted: Record<string, string> = { ...nouns };
    const alone = new Set<string>();
    for (const exception of entries(declared, 'exceptions')) {
        excepted[text(exception, 'command')] = text(exception, 'call');
        alone.add(text(exception, 'command'));
    }
    const closed: string[] = [];
    for (const command of entries(declared, 'commands')) {
        const name = text(command, 'name');
        if (yes(command, 'closed')) {
            closed.push(name);
        }
        const [noun = '', verb] = name.split(' ', 2);
        if (!yes(command, 'bare') || verb === undefined || Object.hasOwn(excepted, noun)) {
            continue;
        }
        excepted[noun] = excepted[name] ?? `${noun}.${verb}`;
    }
    return [excepted, closed, alone];
}

// value: the flags a call reads, as its usage writes them: its inputs but its arguments, the machine it acts on
// among them, then `--plan` for a call that plans, and `--confirm` or `--yes` for one that asks its word or a yes.
function flagsOf(program: Program, name: string): readonly string[] {
    const meta = program.calls.find((handler) => handler.meta().name === name)?.meta();
    if (meta === undefined) {
        return [];
    }
    const flags = told(meta.inputs)
        .filter((one) => one.on || !one.argument)
        .map((one) => written(one));
    if (meta.plans) {
        flags.push('--plan');
    }
    if (meta.names !== '' || meta.word !== '') {
        flags.push('--confirm');
    } else if (meta.confirms) {
        flags.push('--yes');
    }
    return flags;
}

// invariant: what a shell may complete is every command a person may type, by its words, and the flags it takes: the
// commands of `commands.yaml` but the hidden `internal` ones, then each command an extension gives, under the noun of
// its call. The flags of a command are the ones its call reads, as its usage writes them, or, for a command no call
// answers, the options `commands.yaml` gives it; then `--json` and `--help`. Nothing is written by hand, so nothing
// drifts from the calls.
export function typed(
    declared: unknown,
    program: Program,
    parts: readonly string[],
): readonly Typed[] {
    const given = new Map<string, readonly string[]>();
    for (const command of entries(declared, 'commands')) {
        if (text(command, 'group') === 'internal') {
            continue;
        }
        const options = entries(command, 'inputs')
            .filter((one) => text(one, 'as') !== 'argument')
            .map((one) => `--${text(one, 'name')}`);
        given.set(text(command, 'name'), options);
    }
    for (const call of parts) {
        given.set(call.replace('.', ' '), []);
    }
    return [...given.keys()].toSorted().map((said) => {
        const [name, found] = program.named(said.split(' '));
        const flags = found ? flagsOf(program, name) : (given.get(said) ?? []);
        return { flags: [...flags, '--json', '--help'], words: said };
    });
}

// value: the calls `hidden` in `commands.yaml`, which a program asks and no list shows.
export function hiddenOf(declared: unknown): ReadonlySet<string> {
    return new Set(entries(declared, 'hidden').map((one) => text(one, 'call')));
}
