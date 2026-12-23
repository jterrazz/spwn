import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { shims } from '../domain/providers/links.ts';
import { probed } from './system.ts';
import type { Waiting } from './system.ts';
import { account, limit, opening } from './terminal.ts';

// value: one copy of a program a shell of the machine finds: where, and what it says of its version, empty when it says
// nothing on a line of its own.
export type Found = { readonly at: string; readonly version: string };

// value: the copies the shells of a machine find, and whether the account's own shell answered.
export type Finding = { readonly answered: boolean; readonly found: readonly Found[] };

const opens = '%% found';
const closes = '%% end';

// value: the words that ask one shell, whatever it is, where a program is and which version it is.
function asking(name: string): string {
    return `echo "${opens}"; command -v ${name} && ${name} --version; echo "${closes}"`;
}

// invariant: a program is where the shells of a machine find it: the one Spwn runs, with the folders every account of a
// system has and mise's own, then the account's own as a terminal opens it, since nvm and its like are only there. An
// account that opens no terminal finds nothing in one.
export function lookingFor(name: string): string {
    return [
        `(${shims}; PATH="$PATH:/usr/local/bin:/snap/bin\${s:+:$s}"; ${asking(name)}) 2>/dev/null`,
        account,
        '[ -n "$s" ] || s=/bin/sh',
        `case "$s" in */nologin|*/false) echo "${opens}"; echo "${closes}"; exit 0 ;; esac`,
        opening(limit, asking(name)),
    ].join('\n');
}

// value: what a machine that has no copy answers.
export const nowhere = `${opens}\n${closes}\n`.repeat(2);

function copyIn(block: string): readonly Found[] {
    const lines = (block.split(`${closes}\n`)[0] ?? '').split('\n').filter((one) => one !== '');
    const [at, ...rest] = lines;
    return at === undefined ? [] : [{ at, version: rest.at(-1) ?? '' }];
}

export function findingOf(output: string): Finding {
    const blocks = output
        .split(`${opens}\n`)
        .slice(1)
        .filter((one) => one.includes(`${closes}\n`));
    const found = new Map(blocks.flatMap(copyIn).map((one) => [one.at, one]));
    return { answered: blocks.length === 2, found: [...found.values()] };
}

// value: the copies of a program on a machine, as the user and reading only.
export async function finding(
    context: Context,
    machine: Machine,
    name: string,
    wait: Waiting,
): Promise<Finding> {
    const words = ['/bin/sh', '-c', lookingFor(name), 'sh', name];
    const ran = await probed(context, machine, words, { wait }).catch(() => undefined);
    return findingOf(ran?.output ?? '');
}
