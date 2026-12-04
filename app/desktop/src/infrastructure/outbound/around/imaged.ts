import type { Navigation } from '@spwn/core/extension/display';

import type {
    Acted,
    Call,
    Chooses,
    Engine,
    Image,
    ImagesRead,
    Space,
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

// invariant: a machine made of an image this Mac does not hold at all, as last listed, has it fetched first, in the
// invariant: engine's words when it refuses; one held, one held at an older digest, which only the owner's own Update
// invariant: replaces (the REFUSE read's finding 5), and one never listed, are not fetched.
async function fetchedFirst(engine: Engine, call: Call, last: Last): Promise<Acted | undefined> {
    const image = call.call === CREATE ? call.arguments[IMAGE] : undefined;
    const held = last.held?.find((one) => one.name === image);
    if (image === undefined || held?.state !== 'absent') {
        return undefined;
    }
    const outcome = await engine.act({
        arguments: { image },
        call: FETCH,
        confirmed: { kind: 'none' },
    });
    return outcome.state === 'done' ? undefined : outcome;
}

/**
 * The engine framed by the page Images, the desktop's own, drawn at once then once `images` answered the images the
 * engine knows, and again after each Fetch or Delete, and listed in the tree of Machine; New machine chooses its image
 * of the same list, and an image this Mac does not hold is fetched before the machine is made of it, in one press
 * (plan amendment 140 (a)). Every other page, call and line is the engine's.
 */
export function imaged(engine: Engine, images: ImagesRead): Chooses & Engine {
    const open = new Set<() => void>();
    const last: Last = { held: undefined };
    const listed = listing(images, last);
    return {
        ...engine,
        act: async (call) => {
            const refused = await fetchedFirst(engine, call, last);
            if (refused !== undefined) {
                return refused;
            }
            const outcome = await engine.act(call);
            if (call.call === FETCH || call.call === DELETE) {
                for (const again of open) {
                    again();
                }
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
