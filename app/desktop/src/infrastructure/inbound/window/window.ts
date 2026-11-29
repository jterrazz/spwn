import { escaped, isDocument } from '@spwn/extension';
import type { Ask, Page } from '@spwn/extension';

import { pages } from '../../../composition/pages.generated.ts';

function isPage(value: unknown): value is Page {
    return (
        isDocument(value) &&
        ['call', 'id', 'pattern', 'title'].every(
            (field) => typeof Reflect.get(value, field) === 'string',
        )
    );
}

function pagesOf(document: unknown): Page[] {
    const listed: unknown = isDocument(document) ? Reflect.get(document, 'pages') : undefined;
    return Array.isArray(listed) ? listed.filter((page) => isPage(page)) : [];
}

function running(ask: Ask): string {
    const configuration = ask(['configuration', 'show']);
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

function body(ask: Ask, page: Page, name: string): string {
    if (page.code === undefined) {
        return `<p>Its body is blocks, laid out as ${escaped(page.pattern)}.</p>`;
    }
    const drawn = pages[page.code]?.draw(ask([...page.call.split('.'), name]));
    return drawn ?? `<p>This build has no code named ${escaped(page.code)}.</p>`;
}

/**
 * The window of one machine: its pages asked of the core. A page that says code is drawn by the body the generated
 * list gives under that name; a page of blocks is asked nothing here, since its document is the frame's to read. It
 * knows no page and no body by name: what exists is what the program lists.
 */
export function machine(ask: Ask, name: string): string {
    const sections = pagesOf(ask(['machines', 'show', name])).map(
        (page) =>
            `<section id="${escaped(page.id)}"><h2>${escaped(page.title)}</h2>${body(ask, page, name)}</section>`,
    );
    return `<main class="machine">${sections.join('')}${running(ask)}</main>`;
}
