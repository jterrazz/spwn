import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Extension } from '../../../../extension/extension.ts';
import { runOnMachine } from '../../../../extension/extension.ts';
import { defineKey } from '../../../../extension/key.ts';
import { strict } from '../../../../extension/strict.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { writes } from '../../../../kernel/step/step.ts';
import { plan } from '../../../../machine/machinefile/contract/documents.ts';
import { grantedDocument } from '../../../../machine/scope/contract/scope.ts';
import type { Granted } from '../../../../machine/scope/contract/scope.ts';
import { ask } from '../../__setup__/ask.ts';
import { debian } from '../../__setup__/library.ts';
import { fleet } from '../../__setup__/machines.ts';
import type { Fleet, Options } from '../../__setup__/machines.ts';

export const file = 'machines/dev.yaml';
export const manages = 'spwn:\n    scopes: [machines:manage]\n';
export const uses = 'spwn:\n    scopes: [machines:use]\n';
export const looks = 'spwn:\n    scopes: [machines:view]\n';
export const guards = 'protected: true\n';
export const gift =
    'dev may delete or create or change machines and run commands in them; it could only look';

const booted = debian([]);

// value: a key whose one step runs in the guest, which answers it with a failure when it says `fail`.
const poem: Extension = {
    grants: [runOnMachine],
    keys: [
        defineKey({
            name: 'poem',
            plan: async (_context, _machine, wanted) =>
                await Promise.resolve([writes(`say ${wanted}`, ['say', wanted])]),
            wanted: wire.text(),
        }),
    ],
    name: 'poem',
    summary: 'Says a poem.',
};

export function lay(on: Fleet, text: string, at = file): void {
    const path = join(on.project, at);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
}

// value: a fleet whose guests answer `say`, with the file of dev laid in the project.
export async function scoped(
    text: string,
    laid: Parameters<typeof fleet>[0] = [{ name: 'dev', running: true }],
    options: Options = {},
): Promise<Fleet> {
    const on = await fleet(laid, {
        extensions: [poem],
        ...options,
        guests: {
            ...booted,
            answers: (guest, command, input) =>
                command[0] === 'say'
                    ? { errors: '', exit: command[1] === 'fail' ? 1 : 0, output: '' }
                    : booted.answers?.(guest, command, input),
            ...options.guests,
        },
    });
    lay(on, text);
    return on;
}

export async function planned(on: Fleet, ...more: string[]) {
    return strict(await ask(on, 'machinefile', 'plan', '--on', 'dev', file, ...more), plan);
}

export async function applied(on: Fleet, ...more: string[]) {
    const { digest } = await planned(on, ...more);
    return await seen(on, digest, ...more);
}

// value: the file of another machine laid and applied by the owner, its exit.
export async function gives(on: Fleet, name: string, text: string): Promise<number> {
    const at = `machines/${name}.yaml`;
    lay(on, text, at);
    const words = ['--on', name, at];
    const { digest } = strict(await ask(on, 'machinefile', 'plan', ...words), plan);
    const [exit] = await on.run('machinefile', 'apply', ...words, '--seen', digest, '--yes');
    return exit;
}

export async function seen(on: Fleet, digest: string, ...more: string[]) {
    const words = ['--seen', digest, '--yes', ...more];
    return await on.run('machinefile', 'apply', '--on', 'dev', file, ...words);
}

export function says(read: { readonly steps: null | readonly { readonly does: string }[] }) {
    return (read.steps ?? []).map((one) => one.does);
}

export function notes(read: {
    readonly notices?: readonly { readonly says: string }[] | undefined;
}): string {
    return (read.notices ?? []).map((one) => one.says).join('\n');
}

function grantedIn(document: Uint8Array): Partial<Granted> {
    const [granted] = grantedDocument.parse('a row', document);
    return granted ?? {};
}

// value: the rows of the store of scopes, each its key, its scopes and whether it protects.
export async function kept(on: Fleet) {
    const rows = await on.rows();
    return rows
        .filter((row) => row.store === 'machine.scopes')
        .map(({ document, key }) => {
            const { protected: guarded = false, scopes = [] } = grantedIn(document);
            return [key, scopes, guarded];
        });
}
