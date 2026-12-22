import type { Grounds } from '@spwn/core';
import { channels, fileConfiguration } from '@spwn/core/engine/engine';
import type { Core, Sections } from '@spwn/core/engine/engine';
import {
    desktopKey,
    editorKey,
    formerly,
    formerSection,
} from '@spwn/core/engine/engine/contract/preferences';
import { noFolder } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Local } from '@spwn/core/engine/system/contract';
import { build } from '@spwn/core/kernel/configuration/channels';
import { refused as unread } from '@spwn/core/kernel/configuration/configuration';
import { version } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { FailureError, held } from '@spwn/core/kernel/failure/failure';
import { isAbsolute, relative, sep } from 'node:path';

import { foreign } from './modes.ts';
import { composedOr } from './opening.ts';

// invariant: the programs v0.1.0 let the file name are left out, each told once, so a file written for it still starts
// the engine and runs none of them; whatever else their section holds stays, and is refused as it was.
function withoutPrograms(sections: Sections, told: (line: string) => void): Sections {
    const programs = sections.get(formerSection);
    if (programs === undefined) {
        return sections;
    }
    const others = new Map(programs);
    for (const key of [desktopKey, editorKey]) {
        if (others.delete(key)) {
            told(formerly(key));
        }
    }
    const left = new Map(sections);
    left.delete(formerSection);
    return others.size === 0 ? left : left.set(formerSection, others);
}

// invariant: the configuration of the engine is the configuration.yaml of the folder it starts in, read through that
// folder's door once as it is composed (Go `composition.go:507`); a file that holds no sections of keys, or that is not
// the user's the engine runs as, refuses the start as `configuration.refused`, naming what it read.
export async function configured(
    files: Awaited<ReturnType<Local['files']>>,
    uid: number,
    told: (line: string) => void = () => undefined,
): Promise<FailureError | Sections> {
    try {
        return withoutPrograms(await fileConfiguration(files, uid).file(background()), told);
    } catch (error) {
        return unread.because(
            `the file: ${error instanceof Error ? error.message : String(error)}`,
            error,
        );
    }
}

// invariant: an engine with no project, started in the root of the computer as the app starts it, keeps the values of
// the settings of its machines in its data folder, below `settings`, never in `/` (plan amendment 202); an engine
// started in a project keeps them in the project, as the oracle does. A data folder not made yet is made through the
// door of the home, closed to others, when a value is first written; one that stands and that the door cannot open, or
// one outside the home, refuses the start, naming the folder: it never falls back to `/`.
export async function settingsOf(
    local: Pick<Local, 'files'>,
    at: { readonly data: string; readonly home: string; readonly project: string },
): Promise<FailureError | NonNullable<Grounds['settings']> | undefined> {
    if (at.project !== sep) {
        return undefined;
    }
    const below = relative(at.home, at.data);
    if (at.home === '' || below === '' || below.startsWith('..') || isAbsolute(below)) {
        return foreign.of(at.data);
    }
    const open = async (): Promise<Files | undefined> => {
        try {
            return await local.files(at.data);
        } catch (error) {
            if (held(error)?.mode.code !== noFolder.code) {
                throw error;
            }
            return undefined;
        }
    };
    try {
        await open();
    } catch (error) {
        return foreign.because(at.data, error);
    }
    const made = async (context: Context): Promise<Files> => {
        const opened = await open();
        if (opened !== undefined) {
            return opened;
        }
        const home = await local.files(at.home);
        await home.private(context, below);
        return await local.files(at.data);
    };
    return { made, open };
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
        core.link({ commit: build, version }, channels(core.calls), core.calls);
        return core;
    });
}
