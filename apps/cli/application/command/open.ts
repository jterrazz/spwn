import { openOf } from '@spwn/core/engine/engine/contract/open';
import { desktopKey } from '@spwn/core/engine/engine/contract/preferences';
import { bind } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { UnopenedError } from '../gateway/engine.ts';
import type { Message, Output } from '../gateway/output.ts';
import type { Composed } from './composed.ts';
import { answeredHere } from './local.ts';
import { say } from './refused.ts';
import { refusedBefore } from './unopened.ts';

// value: the words of what refused the desktop app's start: an error's message, or the words thrown.
function causeOf(refused: unknown): string {
    if (refused instanceof Error) {
        return refused.message;
    }
    return typeof refused === 'string' ? refused : '';
}

// value: what the command line says of an app that did not start, with what to do when what refused it says so.
function repaired(says: Message | undefined, refused: unknown): Message | undefined {
    return says === undefined || !(refused instanceof UnopenedError)
        ? says
        : { ...says, repair: refused.repair };
}

// invariant: `open` is read by the words, flags and help of every command, and asks no engine: it asks the desktop
// app to start, open or not, and the app starts the engine. It says so once the app was asked, and what refused it,
// screened, when it could not be started; a last start its engine refused is read before the app is asked, since the
// next start blanks it, and said after, so an engine that will refuse again is never only said to be opening; a program the folder names is said, and is not the one asked. Words that
// name no `open` are not asked here.
export async function opened(
    ports: Pick<
        Composed,
        'desktop' | 'header' | 'name' | 'notOpened' | 'opening' | 'refusedLast' | 'strayed'
    >,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const { desktop, header, name = '', notOpened, opening, strayed } = ports;
    let refused: unknown;
    let before = '';
    const program = new Program({
        calls: [
            bind(openOf, async (asking, input) => {
                if ((await strayed?.(desktopKey)) === true) {
                    header?.strayed(desktopKey);
                }
                before = await refusedBefore(ports, asking);
                try {
                    await desktop?.open(asking, input.background === 'true');
                } catch (error) {
                    refused = error;
                }
                return {};
            }),
        ],
        name,
    });
    const [named, found] = program.named(args);
    if (!found || named !== openOf.name) {
        return undefined;
    }
    const answered = await answeredHere(program, context, out, args);
    if (answered !== undefined) {
        return answered === 'helped' ? 0 : answered;
    }
    if (refused !== undefined) {
        return say(out, repaired(notOpened, refused), 'failed', causeOf(refused));
    }
    out.answer({ call: '', document: undefined, words: `${opening?.says ?? ''}\n${before}` });
    return opening?.exit ?? 0;
}
