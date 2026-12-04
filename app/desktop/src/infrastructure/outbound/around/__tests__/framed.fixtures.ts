import type { Asked, PageRead } from '@spwn/core/extension/display';

import type {
    Engine,
    Hypervisor,
    HypervisorRead,
    Image,
    ImagesRead,
} from '../../../../application/gateway/engine.ts';
import type { Mac } from '../../../../application/gateway/shell.ts';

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

// value: the pages a Guide's walk opens, read from its first step.
export function walkedPages(engine: Engine): string[] {
    return Array.from(
        JSON.stringify(read(engine, 'around/guide')).matchAll(/"opens":"(?<page>[^"]+)"/gu),
        (found) => found.groups?.page ?? '',
    );
}
