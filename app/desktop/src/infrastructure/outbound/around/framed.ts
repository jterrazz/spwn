import type { PageDocument, PageRead } from '@spwn/core/extension/display';

import type { Engine } from '../../../application/gateway/engine.ts';
import type { Mac } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { guided } from './guide.ts';
import { settings } from './settings.ts';

function drawn(document: PageDocument): PageRead {
    return { document, kept: false, state: 'read' };
}

/**
 * The engine of this tree, framed by the pages of the desktop's own: the Guide, its step This Mac checked from the
 * `mac` the shell read, and Settings, its Hypervisor named as the hypervisor brick names it. Neither asks the engine
 * anything, and every permission on them says it was not read; every other page, every call and every line are the
 * engine's.
 */
export function framed(engine: Engine, mac: Mac | undefined): Engine {
    return {
        ...engine,
        read: (page, asked, heard) => {
            const walked = guided(page, { mac, permissions: 'unread' });
            if (walked !== undefined) {
                heard(drawn(walked));
                return () => undefined;
            }
            if (page === AROUND.settings) {
                heard(drawn(settings(asked, 'unread')));
                return () => undefined;
            }
            return engine.read(page, asked, heard);
        },
    };
}
