import { channels, fileConfiguration } from '@spwn/core/engine/engine';
import type { Core, Sections } from '@spwn/core/engine/engine';
import type { Local } from '@spwn/core/engine/system/contract';
import { refused as unread } from '@spwn/core/kernel/configuration/configuration';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { sep } from 'node:path';

import { foreign } from './modes.ts';
import { composedOr } from './opening.ts';

// invariant: the configuration of the engine is the configuration.yaml of the folder it starts in, read through that
// folder's door once as it is composed (Go `composition.go:507`); a file that holds no sections of keys, or that is not
// the user's the engine runs as, refuses the start as `configuration.refused`, naming what it read.
export async function configured(
    files: Awaited<ReturnType<Local['files']>>,
    uid: number,
): Promise<FailureError | Sections> {
    try {
        return await fileConfiguration(files, uid).file(background());
    } catch (error) {
        return unread.because(
            `the file: ${error instanceof Error ? error.message : String(error)}`,
            error,
        );
    }
}

// invariant: an engine with no project, started in the root of the computer as the app starts it, keeps the values of
// the settings of its machines in its data folder, below `settings`, never in `/` (plan amendment 202); an engine
// started in a project keeps them in the project, as the oracle does. A data folder the door cannot open refuses the
// start, naming the folder: it never falls back to `/`.
export async function settingsOf(
    local: Pick<Local, 'files'>,
    at: { readonly data: string; readonly project: string },
): Promise<Awaited<ReturnType<Local['files']>> | FailureError | undefined> {
    if (at.project !== sep) {
        return undefined;
    }
    try {
        return await local.files(at.data);
    } catch (error) {
        return foreign.because(at.data, error);
    }
}

// invariant: the link of this Mac is joined once the engine is composed, on every call it answers and their channels,
// as the oracle's program joins it (Go `program.go:203`): its door then answers those calls behind the book of devices,
// and its ssh agent answers; a program whose calls give no channels refuses the start.
export function joined<Composed extends Pick<Core, 'calls' | 'link'>>(
    core: Composed | FailureError,
): Composed | FailureError {
    if (core instanceof FailureError) {
        return core;
    }
    return composedOr(() => {
        core.link({ commit: '', version: '' }, channels(core.calls), core.calls);
        return core;
    });
}
