import { soundButton } from '../../../../kernel/page/button.ts';
import type { Button } from '../../../../kernel/page/button.ts';
import { refusal, soundNavigation } from '../../../../kernel/page/page.ts';
import type { Read, Navigation as Tree } from '../../../../kernel/page/page.ts';
import { unlisted, unread, unsound } from '../../contract/navigation.ts';

// value: the judge of a refusal of the machines, asked with the error they were refused with before it is wrapped;
// none knows no remedy.
export type Remedy = (error: unknown) => Button | undefined;

// invariant: a tree is answered only sound, its remedies judged as any button.
export function sounded(built: Tree): Tree {
    const said = soundNavigation(built);
    if (said !== '') {
        throw unlisted.because('the tree', new Error(said));
    }
    return built;
}

// invariant: a remedy the judge hands is carried as it is when it is a sound button; one that is not fails the read.
function remedied(remedy: Remedy | undefined, error: unknown): Button | undefined {
    const button = remedy?.(error);
    if (button !== undefined && soundButton(button) !== '') {
        throw unsound.because('the remedy of the machines', new Error(soundButton(button)));
    }
    return button;
}

// value: a page read where the machines could not be listed: unread, by the code and the sentence of that refusal,
// with the remedy the judge knows for the error the listing refused with, none when it knows none.
export function machinesRefused(error: unknown, remedy: Remedy | undefined): Read {
    const refused = unread.because('the machines', error);
    return refusal({
        marked: refused.mode.code,
        remedy: remedied(remedy, error),
        why: refused.mode.when,
    });
}
