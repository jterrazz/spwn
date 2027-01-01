import { on } from '../../../../extension/adapter.ts';
import { defineCall } from '../../../../extension/bind.ts';
import type { Call } from '../../../../extension/command.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { bind } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { covered, previewOf } from '../../contract/preview.ts';
import { followable } from './followable.ts';
import { Foreseeing } from './foreseeing.ts';
import type { Seer } from './foreseeing.ts';
import type { Files } from './gateway/files.ts';
import type { Foresee } from './gateway/foresee.ts';
import type { Pieces } from './gateway/pieces.ts';
import type { Root } from './gateway/root.ts';
import { Machinefiles } from './machinefile.ts';
import { ownersOf } from './planning.ts';
import { pressed, Presses } from './presses.ts';
import { Showing } from './showing.ts';

// value: this brick as a part that adapts to a system, which the engine hands what the machine says it is, read, where
// any other part is handed what it said last. It applies everywhere.
const asking: Extension = {
    adapters: [{ by: [on('any')], name: 'system', optional: true }],
    name: 'machinefile',
    summary: 'What a machine says it is, read to hold its plan to a preview.',
};

// value: what previews are read with, and the one memory of presses this brick and a create share.
export function foreseeing(
    given: Pick<Foresee, 'blank' | 'known' | 'unchosen'>,
    creation: Foresee['creation'] | undefined,
    engine: {
        readonly mark: Foresee['mark'];
        readonly now: Foresee['now'];
        readonly open: (part: Extension) => Followed['open'];
    },
): Seer | undefined {
    const { mark, now } = engine;
    const told: Foresee['told'] = async (context, machine) => {
        const opened = await engine.open(asking)(context, machine);
        return opened.facts();
    };
    return creation && { ...given, creation, mark, now, presses: new Presses(), told };
}

// value: the call that holds a machine's plan to its preview; none for a program handed nothing to read one with.
export function coveredBy(
    files: Files,
    keys: readonly Key[],
    seer: Seer | undefined,
): readonly Call[] {
    if (seer === undefined) {
        return [];
    }
    const foreseen = new Foreseeing(files, keys, seer);
    return [
        defineCall({
            declaration: covered,
            run: async (context, machine, input) => await foreseen.covered(context, machine, input),
        }),
    ];
}

// value: the preview of a file, asked of no machine; none for a program handed nothing to read one with.
export function previewing(
    files: Files,
    keys: readonly Key[],
    seer: Seer | undefined,
): readonly Handler[] {
    if (seer === undefined) {
        return [];
    }
    const foreseen = new Foreseeing(files, keys, seer);
    return [bind(previewOf, async (context, input) => await foreseen.preview(context, input))];
}

// value: what shows the composition of a file, and judges one for who would change it.
export function showingOf(
    files: Files,
    keys: readonly Key[],
    given: { readonly pieces: Pieces | undefined; readonly seer: Seer | undefined },
): Showing {
    const foreseen = given.seer && new Foreseeing(files, keys, given.seer);
    return new Showing({
        files,
        owners: ownersOf(keys),
        pieces: given.pieces,
        planned: foreseen && (async (context, file) => await foreseen.readable(context, file)),
    });
}

// value: what a create follows a file with: the keys and the port of root of an apply, `open`, which answers the handle
// of this brick on a machine, and what previews are read with.
export type Followed = {
    readonly keys: readonly Key[];
    readonly open: (context: Context, machine: string) => Promise<Machine>;
    readonly root: Root | undefined;
    readonly seer?: Seer | undefined;
};

// value: what a create `--from` a file is handed, over what an image build is handed, read as `compose`
// reads: each key the file declares, its chain resolved with no machine in mind, where its defaults are read, the file
// refused there when the machine could not follow it, so it makes nothing; and the file followed by the machine once
// made, as `machinefile follow` follows it, through the handle `open` answers. `promised` says, before anything is made, why a create may not be tied to a preview: none this
// engine showed of that file as it stands, one that covers no plan, or no word, or one already spent.
export function instancing(
    files: Files,
    given: Followed,
): {
    readonly follow: (
        context: Context,
        machine: string,
        file: string,
        press?: { readonly preview: string; readonly word: string },
    ) => Promise<void>;
    readonly promised: (
        context: Context,
        file: string,
        press: { readonly preview: string; readonly word: string },
    ) => Promise<'spent' | 'uncoverable' | 'unread' | undefined>;
    readonly resolved: (context: Context, file: string) => Promise<ReadonlyMap<string, string>>;
} {
    const machinefiles = new Machinefiles(files, given.keys, given.root);
    return {
        follow: async (context, machine, file, press) => {
            const opened = await given.open(context, machine);
            const input = { machinefile: file };
            await machinefiles.follow(context, opened, input);
            await pressed(context, given.seer, opened, { file, preview: '', word: '', ...press });
        },
        promised: async (context, file, { preview, word }) => {
            const { seer } = given;
            if (seer === undefined) {
                return 'unread';
            }
            const reader = new Foreseeing(files, given.keys, seer);
            const why = await reader.untied(context, file, preview);
            return why ?? (seer.presses.spend(word) ? undefined : 'spent');
        },
        resolved: async (context, file) =>
            followable(await machinefiles.resolved(context, file), ownersOf(given.keys)),
    };
}
