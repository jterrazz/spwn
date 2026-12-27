import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Runner } from '../../../contract/local.ts';

// value: the one `osascript` of macOS, by its absolute path, never one found on a PATH.
const osascript = '/usr/bin/osascript';

// value: how long the question waits for the owner, in seconds: past it the dialog gives up, which is a refusal, so a
// plan nobody answers lets go of root and the next plan may ask.
export const patience = 300;

// value: the dialog macOS draws for the question: its words are the first argument, never a word of the script, the
// answer is typed hidden, and only "Allow" answers it; "Don't Allow", the window closed, and nobody answering in time
// all end it as cancelled, with nothing said.
const dialog = [
    'on run argv',
    `set answered to display dialog (item 1 of argv) default answer "" with hidden answer buttons {"Don't Allow", "Allow"} default button "Allow" cancel button "Don't Allow" with title "Spwn" with icon caution giving up after ${String(patience)}`,
    'if gave up of answered then error number -128',
    'return text returned of answered',
    'end run',
].join('\n');

// value: the most the dialog says: a password, never more than a line.
const most = 64 * 1024;

// invariant: the owner is asked the question as sudo handed it, whole, by a dialog of macOS's own, and what he typed is
// answered once, never kept, never written but to whoever asked: a dialog refused, given up, that could not be drawn
// (no session at the screen, no osascript: any system but a Mac) or that ended in any other way answers nothing, which
// sudo reads as no password.
export async function asked(
    programs: Runner,
    context: Context,
    question: string,
): Promise<string | undefined> {
    try {
        const ran = await programs.run(context, {
            args: ['-e', dialog, question],
            env: [],
            most,
            program: osascript,
        });
        return ran.exit === 0 ? ran.output.replace(/\n$/u, '') : undefined;
    } catch {
        return undefined;
    }
}
