import type { Navigation } from '@spwn/core/extension/display';

import type {
    Acted,
    Call,
    Chooses,
    Engine,
    Image,
    ImagesRead,
    Space,
    Staged,
    Stages,
} from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { CREATE, DELETE, FETCH, IMAGE, imageChoices, imagesPage } from './images.ts';

// value: the entry of the page Images, which the tree of Machine lists beside the pages over every machine.
const ENTRY = { label: 'Images', mark: 'image', nested: false, page: AROUND.images } as const;

// value: the page over every machine the group Images joins is listed by.
const OVERVIEW = 'machine/overview';

// invariant: the page Images is listed once in the tree of Machine, after the pages over every machine, in the group
// invariant: that holds the Overview, or a group of its own when none does; the rest of the tree is the engine's.
function listedIn(navigation: Navigation<Space>): Navigation<Space> {
    const at = navigation.machine.findIndex((group) =>
        group.entries.some((entry) => entry.page === OVERVIEW),
    );
    const machine =
        at === -1
            ? [...navigation.machine, { entries: [ENTRY] }]
            : navigation.machine.map((group, place) =>
                  place === at ? { ...group, entries: [...group.entries, ENTRY] } : group,
              );
    return { ...navigation, machine };
}

// value: the images held by what was listed last, read again each time any asking answers.
type Last = { held: readonly Image[] | undefined };

function listing(images: ImagesRead, last: Last): ImagesRead {
    return (heard) =>
        images((read) => {
            last.held = read ?? last.held;
            heard(read);
        });
}

// value: how often the open page Images reads the images again while a fetch runs: the window's staged read of the
// engine's own word, never a measure of its own.
const EVERY = 2000;

// value: the wait of the window itself.
function waited(ms: number, then: () => void): void {
    globalThis.setTimeout(then, ms);
}

// value: who follows the stage of New machine, and the stage now.
type Staging = {
    readonly heard: Set<(stage: Staged | undefined) => void>;
    now: Staged | undefined;
};

function staged(staging: Staging, stage: Staged | undefined): void {
    staging.now = stage;
    for (const heard of staging.heard) {
        heard(stage);
    }
}

// value: what the frame holds beside the engine: the images last listed, the stage of New machine, and a fetch made so
// that the open page Images follows it.
type Framing = {
    readonly fetch: (call: Call) => Promise<Acted>;
    readonly last: Last;
    readonly staging: Staging;
};

// invariant: a machine made of an image this Mac does not hold at all, as last listed, has it fetched first, in the
// invariant: engine's words when it refuses; one held, one held at an older digest, which only the owner's own Update
// invariant: replaces (the REFUSE read's finding 5), and one never listed, are not fetched. Its stage is said as it
// invariant: passes: the fetch, then the making, which the caller ends (plan amendment 146).
async function fetchedFirst(
    call: Call,
    { fetch, last, staging }: Framing,
): Promise<Acted | undefined> {
    const image = call.call === CREATE ? call.arguments[IMAGE] : undefined;
    const held = last.held?.find((one) => one.name === image);
    if (image === undefined || held?.state !== 'absent') {
        return undefined;
    }
    const machine = call.arguments.name ?? '';
    staged(staging, { image, machine, step: 'fetch' });
    const outcome = await fetch({ arguments: { image }, call: FETCH, confirmed: { kind: 'none' } });
    if (outcome.state !== 'done') {
        return outcome;
    }
    staged(staging, { image, machine, step: 'make' });
    return undefined;
}

/** What waits `ms` milliseconds, then does `then`. */
type Later = (ms: number, then: () => void) => void;

// invariant: while a fetch runs, each open page Images reads the images again every `EVERY`, so it draws what the
// invariant: engine says of the image fetched; once the last one ended, each reads them once more and no read waits.
function following(
    engine: Engine,
    open: ReadonlySet<() => void>,
    later: Later,
): (call: Call) => Promise<Acted> {
    let running = 0;
    const again = (): void => {
        for (const one of open) {
            one();
        }
    };
    const turn = (): void => {
        if (running > 0) {
            again();
            later(EVERY, turn);
        }
    };
    return async (call) => {
        running += 1;
        if (running === 1) {
            later(EVERY, turn);
        }
        try {
            return await engine.act(call);
        } finally {
            running -= 1;
            again();
        }
    };
}

/**
 * The engine framed by the page Images, the desktop's own, drawn at once then once `images` answered the images the
 * engine knows, again after each Fetch or Delete and at each turn of `later` while a fetch runs, and listed in the
 * tree of Machine; New machine chooses its image of the same list, and an image this Mac does not hold is fetched
 * before the machine is made of it, in one press, its stages said as they pass (plan amendments 140 (a), 146). Every
 * other page, call and line is the engine's.
 */
export function imaged(
    engine: Engine,
    images: ImagesRead,
    later: Later = waited,
): Chooses & Engine & Stages {
    const open = new Set<() => void>();
    const last: Last = { held: undefined };
    const listed = listing(images, last);
    const staging: Staging = { heard: new Set(), now: undefined };
    const fetch = following(engine, open, later);
    return {
        ...engine,
        act: async (call) => {
            const refused = await fetchedFirst(call, { fetch, last, staging });
            if (refused !== undefined) {
                staged(staging, undefined);
                return refused;
            }
            const outcome = await (call.call === FETCH ? fetch(call) : engine.act(call));
            if (call.call === DELETE) {
                for (const again of open) {
                    again();
                }
            }
            if (staging.now !== undefined && call.call === CREATE) {
                staged(staging, undefined);
            }
            return outcome;
        },
        choices: (call, input, heard) => {
            if (call !== CREATE || input !== IMAGE) {
                heard(undefined);
                return () => undefined;
            }
            return listed((read) => {
                heard(read === undefined ? undefined : imageChoices(read));
            });
        },
        navigate: (heard) =>
            engine.navigate((navigation) => {
                heard(listedIn(navigation));
            }),
        stages: (heard) => {
            staging.heard.add(heard);
            heard(staging.now);
            return () => {
                staging.heard.delete(heard);
            };
        },
        read: (page, asked, heard) => {
            if (page !== AROUND.images) {
                return engine.read(page, asked, heard);
            }
            heard({ document: imagesPage(undefined), kept: false, state: 'read' });
            let hang: (() => void) | undefined;
            const again = (): void => {
                hang?.();
                hang = listed((read) => {
                    heard({ document: imagesPage(read ?? 'unread'), kept: false, state: 'read' });
                });
            };
            again();
            open.add(again);
            return () => {
                open.delete(again);
                hang?.();
            };
        },
    };
}
