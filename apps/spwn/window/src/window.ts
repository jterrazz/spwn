import { escaped, isDocument } from '@spwn/extension';
import type { Ask, Tab } from '@spwn/extension';

import { displays } from './displays.generated.ts';

function isTab(value: unknown): value is Tab {
    return (
        isDocument(value) &&
        ['call', 'display', 'id', 'title'].every(
            (field) => typeof Reflect.get(value, field) === 'string',
        )
    );
}

function tabsOf(document: unknown): Tab[] {
    const tabs: unknown = isDocument(document) ? Reflect.get(document, 'tabs') : undefined;
    return Array.isArray(tabs) ? tabs.filter((tab) => isTab(tab)) : [];
}

/** How the program runs, as the engine answers it: the window reads no environment of its own. */
function running(ask: Ask): string {
    const configuration = ask(['engine', 'configuration']);
    const sections: unknown = isDocument(configuration)
        ? Reflect.get(configuration, 'sections')
        : undefined;
    const engine: unknown = Array.isArray(sections) ? sections[0] : undefined;
    const keys: unknown = isDocument(engine) ? Reflect.get(engine, 'keys') : undefined;
    const first: unknown = Array.isArray(keys) ? keys[0] : undefined;
    if (!isDocument(first)) {
        return '';
    }
    return `<footer>${escaped(String(Reflect.get(first, 'name')))}: ${escaped(String(Reflect.get(first, 'value')))}</footer>`;
}

/**
 * The window of one machine: its tabs asked of the core, each drawn by the display its tab names. It knows no tab and
 * no display by name: what exists is what the program lists.
 */
export function machine(ask: Ask, name: string): string {
    const sections = tabsOf(ask(['machine', 'read', name])).map((tab) => {
        const drawn = displays[tab.display]?.draw(ask([...tab.call.split('.'), name]));
        const body = drawn ?? `<p>This build has no display named ${escaped(tab.display)}.</p>`;
        return `<section id="${escaped(tab.id)}"><h2>${escaped(tab.title)}</h2>${body}</section>`;
    });
    return `<main class="machine">${sections.join('')}${running(ask)}</main>`;
}
