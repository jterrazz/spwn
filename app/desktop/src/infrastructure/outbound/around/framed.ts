import type { Asked, Navigation, PageDocument, PageRead } from '@spwn/core/extension/display';

import type {
    Acted,
    Call,
    Engine,
    Hypervisor,
    HypervisorRead,
    Image,
    ImagesRead,
    Space,
} from '../../../application/gateway/engine.ts';
import type { Mac, Permissions } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { guided } from './guide.ts';
import { CREATE, DELETE, FETCH, IMAGE, imageChoices, imagesPage } from './images.ts';
import { settings } from './settings.ts';

/**
 * What the shell lets the pages of the desktop's own do with the permissions of macOS: `read` them, each time a page
 * that says them is opened, none when nothing could be read; and `allow`, which has macOS ask the owner whether the
 * app may post notifications.
 */
export type Permitted = {
    readonly allow: () => void;
    readonly read: (heard: (read: Permissions | undefined) => void) => () => void;
};

// value: the call and the permission of the Allow the owner presses for the notifications, and what the window says
// value: once it has macOS ask.
const ALLOWED = { call: 'permissions.ask', target: 'Notifications' } as const;
const ASKING = 'macOS asks you now whether Spwn Next may post notifications';

// value: the entry of the page Images, which the tree of Machine lists beside the pages over every machine.
const IMAGES_ENTRY = { label: 'Images', mark: 'image', nested: false, page: AROUND.images } as const;

function drawn(document: PageDocument): PageRead {
    return { document, kept: false, state: 'read' };
}

type Known = {
    readonly images: readonly Image[] | 'unread' | undefined;
    readonly permissions: Permissions | undefined;
    readonly shown: Hypervisor | undefined;
};

// value: the page of the desktop's own a name opens, drawn from what was read so far, "not read" while none answered.
function own(
    page: string,
    asked: Asked,
    mac: Mac | undefined,
    known: Known,
): PageDocument | undefined {
    if (page === AROUND.images) {
        return imagesPage(known.images);
    }
    const permissions = known.permissions ?? 'unread';
    return (
        guided(page, { hypervisor: known.shown ?? 'unread', mac, permissions }) ??
        (page === AROUND.settings ? settings(asked, permissions, known.shown) : undefined)
    );
}

// invariant: the hypervisor is asked only by the two pages that draw it, the Guide's step This Mac and the tab
// invariant: Hypervisor of Settings: each ask reads Tart's copy whole, so no other page pays for it.
function drawsHypervisor(page: string, asked: Asked): boolean {
    return (
        page === `${AROUND.guide}/this-mac` ||
        (page === AROUND.settings && asked.tabs === 'hypervisor')
    );
}

// invariant: every step of the Guide reads the permissions, its Ready sums them, and so does the tab Permissions.
function drawsPermissions(page: string, asked: Asked): boolean {
    return page !== AROUND.images && (page !== AROUND.settings || asked.tabs !== 'hypervisor');
}

// invariant: the page Images is listed once in the tree of Machine, after the pages over every machine, in the group
// invariant: that holds the Overview, or a group of its own when none does; the rest of the tree is the engine's.
function withImages(navigation: Navigation<Space>): Navigation<Space> {
    const at = navigation.machine.findIndex((group) =>
        group.entries.some((entry) => entry.page === 'machine/overview'),
    );
    const machine =
        at === -1
            ? [...navigation.machine, { entries: [IMAGES_ENTRY] }]
            : navigation.machine.map((group, place) =>
                  place === at ? { ...group, entries: [...group.entries, IMAGES_ENTRY] } : group,
              );
    return { ...navigation, machine };
}

// value: the image a New machine was given, when it was given one.
function imageOf(call: Call): string | undefined {
    return call.call === CREATE ? call.arguments[IMAGE] : undefined;
}

/**
 * The engine of this tree, framed by the pages of the desktop's own: the Guide, its step This Mac checked from the
 * `mac` the shell read, Settings, and Images, each drawn at once; the step This Mac and the tab Hypervisor are drawn
 * again once `hypervisor` answered the hypervisor the engine read of its own copy; the page Images once `images`
 * answered the images the engine knows, and again after each Fetch or Delete; the steps that ask macOS and the tab
 * Permissions are drawn again once the shell `permitted` read them, and say they were not read until then, or where no
 * shell reads them. Allow for the notifications is handed to the shell. New machine chooses its image of the images the
 * engine knows, and an image this Mac does not hold at the digest this build pins is fetched before the machine is
 * made of it, in one press. Every other page, every call and every line are the engine's. A page closed is drawn no
 * more.
 */
export function framed(
    engine: Engine,
    mac: Mac | undefined,
    hypervisor: HypervisorRead,
    permitted?: Permitted,
    images?: ImagesRead,
): Engine {
    const listeners = new Set<() => void>();
    let last: readonly Image[] | undefined;
    const listing: ImagesRead = (heard) => {
        if (images === undefined) {
            heard(undefined);
            return () => undefined;
        }
        return images((read) => {
            last = read ?? last;
            heard(read);
        });
    };
    const fetched = async (call: Call): Promise<Acted | undefined> => {
        const image = imageOf(call);
        const held = last?.find((one) => one.name === image);
        if (image === undefined || held === undefined || held.state === 'here') {
            return undefined;
        }
        const outcome = await engine.act({
            arguments: { image },
            call: FETCH,
            confirmed: { kind: 'none' },
        });
        return outcome.state === 'done' ? undefined : outcome;
    };
    return {
        ...engine,
        act: async (call) => {
            if (
                permitted !== undefined &&
                call.call === ALLOWED.call &&
                call.target === ALLOWED.target
            ) {
                permitted.allow();
                return { says: ASKING, state: 'done' };
            }
            const refused = await fetched(call);
            if (refused !== undefined) {
                return refused;
            }
            const outcome = await engine.act(call);
            if (call.call === FETCH || call.call === DELETE) {
                for (const again of listeners) {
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
            return listing((read) => {
                heard(read === undefined ? undefined : imageChoices(read));
            });
        },
        navigate: (heard) =>
            engine.navigate((navigation) => {
                heard(withImages(navigation));
            }),
        read: (page, asked, heard) => {
            let known: Known = { images: undefined, permissions: undefined, shown: undefined };
            const first = own(page, asked, mac, known);
            if (first === undefined) {
                return engine.read(page, asked, heard);
            }
            heard(drawn(first));
            const again = (now: Known): void => {
                known = now;
                const document = own(page, asked, mac, known);
                if (document !== undefined) {
                    heard(drawn(document));
                }
            };
            let hang: (() => void) | undefined;
            const list = (): void => {
                hang?.();
                hang = listing((read) => {
                    again({ ...known, images: read ?? 'unread' });
                });
            };
            if (page === AROUND.images) {
                list();
                listeners.add(list);
            }
            const stops = [
                drawsHypervisor(page, asked)
                    ? hypervisor((shown) => {
                          if (shown !== undefined) {
                              again({ ...known, shown });
                          }
                      })
                    : undefined,
                permitted !== undefined && drawsPermissions(page, asked)
                    ? permitted.read((permissions) => {
                          if (permissions !== undefined) {
                              again({ ...known, permissions });
                          }
                      })
                    : undefined,
            ];
            return () => {
                listeners.delete(list);
                hang?.();
                for (const stop of stops) {
                    stop?.();
                }
            };
        },
    };
}
