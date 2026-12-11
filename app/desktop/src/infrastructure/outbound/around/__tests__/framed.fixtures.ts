import type { Action, Asked, PageRead } from '@spwn/core/extension/display';

import type {
    Call,
    Engine,
    Hypervisor,
    HypervisorRead,
    Image,
    ImagesRead,
} from '../../../../application/gateway/engine.ts';
import type { Granted, Mac, Reached } from '../../../../application/gateway/shell.ts';
import type { Permitted } from '../framed.ts';

export const GB = 1000 ** 3;

// value: two images the engine knows: one this Mac holds, one it does not.
export const IMAGES: readonly Image[] = [
    { name: 'ubuntu-24.04', state: 'here', system: 'linux' },
    { name: 'macos', state: 'absent', system: 'darwin' },
];

// value: an engine's images, answered after a turn (`read`) or at once (`now`), each ask counted.
export function listingOf(images: readonly Image[] | undefined): {
    readonly asked: () => number;
    readonly now: ImagesRead;
    readonly read: ImagesRead;
} {
    let asked = 0;
    return {
        asked: () => asked,
        now: (heard) => {
            asked += 1;
            heard(images);
            return () => undefined;
        },
        read: (heard) => {
            asked += 1;
            queueMicrotask(() => {
                heard(images);
            });
            return () => undefined;
        },
    };
}

export const apple: Mac = { chip: 'apple', free: 182 * GB };

// value: the shell of the release's window as the frame reads it: one that read nothing of this Mac, one on Apple silicon.
export const BLIND = { app: 'Spwn' } as const;
export const ON_APPLE = { app: 'Spwn', mac: apple } as const;

// value: an engine that answers every page it is asked as absent, and remembers the names it was asked.
export function asking(): { readonly asked: string[]; readonly engine: Engine } {
    const asked: string[] = [];
    return {
        asked,
        engine: {
            act: async () => await Promise.resolve({ says: 'done', state: 'done' }),
            follow: () => () => undefined,
            list: () => () => undefined,
            navigate: () => () => undefined,
            plan: async () => await Promise.resolve({ state: 'refused', why: 'no plan is read' }),
            read: (page, _asked, heard) => {
                asked.push(page);
                heard({ state: 'absent' });
                return () => undefined;
            },
        },
    };
}

// value: the drawing of a page heard before anything pending answered.
export function read(engine: Engine, page: string, asked: Asked = {}): PageRead {
    let heard: PageRead = { state: 'loading' };
    engine.read(page, asked, (answer) => {
        heard = answer;
    });
    return heard;
}

export function badge(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.badge : undefined;
}

export function says(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.says : undefined;
}

export function detail(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.detail : undefined;
}

// value: an engine that shows no hypervisor: nothing could be read.
export function unknown(heard: (shown: Hypervisor | undefined) => void): () => void {
    queueMicrotask(() => {
        heard(undefined);
    });
    return () => undefined;
}

// value: a hypervisor the engine shows once the microtasks queued before it ran, and how many times it was asked.
export function showing(shown: Hypervisor): {
    readonly asked: () => number;
    readonly read: HypervisorRead;
} {
    let count = 0;
    return {
        asked: () => count,
        read: (heard) => {
            count += 1;
            queueMicrotask(() => {
                heard(shown);
            });
            return () => undefined;
        },
    };
}

// value: the last drawing of a page once the answer its hypervisor queued was heard.
export async function readSettled(
    engine: Engine,
    page: string,
    asked: Asked = {},
): Promise<PageRead> {
    let heard: PageRead = { state: 'loading' };
    engine.read(page, asked, (answer) => {
        heard = answer;
    });
    await Promise.resolve();
    return heard;
}

// value: every permission macOS gives a read of, read as not asked, which a case changes one at a time.
export const NONE: Granted = {
    login: 'not-asked',
    notifications: 'not-asked',
    'touch-id': 'not-asked',
};

/** A shell as `permitting` makes it, with what it counted. */
export type Permitting = {
    readonly allowed: () => number;
    readonly opened: () => number;
    readonly permitted: Permitted;
    readonly tried: () => number;
};

// invariant: a shell as the one of macOS behaves: its read answers what macOS said of the permissions it reads, once
// invariant: the microtasks queued before it ran, with Local Network as the last try left it, untried before any; a try
// invariant: answers the next of `tries`, each a word the process says; it counts each Allow, try and opening of the pane.
export function permitting(said: Granted | undefined, tries: readonly Reached[] = []): Permitting {
    let count = 0;
    let opened = 0;
    let tried = 0;
    let reached: Reached = 'untried';
    return {
        allowed: () => count,
        opened: () => opened,
        permitted: {
            allow: () => {
                count += 1;
            },
            open: () => {
                opened += 1;
            },
            reach: async () => {
                reached = tries[tried] ?? 'unread';
                tried += 1;
                return await Promise.resolve(reached);
            },
            read: (heard) => {
                queueMicrotask(() => {
                    heard(said === undefined ? undefined : { ...said, 'local-network': reached });
                });
                return () => undefined;
            },
        },
        tried: () => tried,
    };
}

export function actions(answer: PageRead): readonly Action[] {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.actions : [];
}

// value: what a step's Ask is: absent, open, or closed with what it waits for.
export function askedOf(answer: PageRead): string {
    const ask = actions(answer).find((action) => action.label === 'Ask');
    if (ask === undefined) {
        return 'none';
    }
    return ask.kind === 'call' && ask.waits !== undefined ? ask.waits : 'open';
}

// value: the call of a button, as the window hands it to `act` when it is pressed.
export function pressing(action: Action | undefined): Call {
    if (action?.kind !== 'call') {
        throw new Error('the button is no call');
    }
    return {
        arguments: action.arguments ?? {},
        call: action.call,
        confirmed: { kind: 'none' },
        target: action.target ?? '',
    };
}

// value: Local Network's Ask, as its step draws it.
export const TRY: Call = {
    arguments: {},
    call: 'permissions.ask',
    confirmed: { kind: 'none' },
    target: 'Local Network',
};

// value: the pages a Guide's walk opens, read from its first step.
export function walkedPages(engine: Engine): string[] {
    return Array.from(
        JSON.stringify(read(engine, 'around/guide')).matchAll(/"opens":"(?<page>[^"]+)"/gu),
        (found) => found.groups?.page ?? '',
    );
}
