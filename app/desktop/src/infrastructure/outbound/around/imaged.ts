import type { Navigation } from '@spwn/core/extension/display';

import type {
    Chooses,
    Engine,
    ImagesRead,
    Space,
    Stages,
} from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { fetching, waited } from './fetched.ts';
import type { Last, Later } from './fetched.ts';
import { CREATE, IMAGE, imageChoices, imagesPage } from './images.ts';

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

function listing(images: ImagesRead, last: Last): ImagesRead {
    return (heard) =>
        images((read) => {
            last.held = read ?? last.held;
            heard(read);
        });
}

// invariant: the page Images is drawn at once, then once the images are listed, and again each time it is told to;
// invariant: it is told no more once it is left.
function imagesRead(listed: ImagesRead, open: Set<() => void>): Engine['read'] {
    return (_page, _asked, heard) => {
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
    const read = imagesRead(listed, open);
    return {
        ...engine,
        ...fetching(engine, { last, later, open }),
        choices: (call, input, heard) => {
            if (call !== CREATE || input !== IMAGE) {
                heard(undefined);
                return () => undefined;
            }
            return listed((known) => {
                heard(known === undefined ? undefined : imageChoices(known));
            });
        },
        navigate: (heard) =>
            engine.navigate((navigation) => {
                heard(listedIn(navigation));
            }),
        read: (page, asked, heard) =>
            page === AROUND.images ? read(page, asked, heard) : engine.read(page, asked, heard),
    };
}
