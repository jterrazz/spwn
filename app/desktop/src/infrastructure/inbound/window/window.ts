import type {
    Ask,
    CodedPage,
    NavigationEntry,
    Page,
    PageDocument,
} from '@spwn/core/extension/display';
import { escaped, isDocument } from '@spwn/core/extension/display';

// value: the bodies in code a window draws when it is handed none: no part of the program writes a page in code, so
// the list the retired generator wrote was empty (PLAN-TS section 2.5: no generated copy between two TypeScript files).
const UNCODED: Readonly<Record<string, CodedPage>> = {};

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

function listOf(document: unknown, key: string): unknown[] {
    const listed: unknown = isDocument(document) ? Reflect.get(document, key) : undefined;
    return Array.isArray(listed) ? listed : [];
}

function isEntry(value: unknown): value is NavigationEntry {
    return (
        isDocument(value) &&
        ['label', 'mark', 'page'].every((field) => typeof Reflect.get(value, field) === 'string')
    );
}

// invariant: the window forms no name of a page: it reads the tree, finds the place the machine opens, and holds
// each name as its entry gave it.
function entriesOf(navigation: unknown, name: string): NavigationEntry[] {
    const place = listOf(navigation, 'places').find((candidate) => {
        const entry: unknown = isDocument(candidate) ? Reflect.get(candidate, 'entry') : undefined;
        return isEntry(entry) && entry.label === name;
    });
    return listOf(place, 'groups')
        .flatMap((group) => listOf(group, 'entries'))
        .filter((entry) => isEntry(entry));
}

function isRead(value: unknown): value is PageDocument {
    return (
        isDocument(value) &&
        typeof Reflect.get(value, 'says') === 'string' &&
        Array.isArray(Reflect.get(value, 'blocks'))
    );
}

function block(written: unknown): string {
    const kind: unknown = isDocument(written) ? Reflect.get(written, 'kind') : undefined;
    const title: unknown = isDocument(written) ? Reflect.get(written, 'title') : undefined;
    const detail: unknown = isDocument(written) ? Reflect.get(written, 'detail') : undefined;
    const said = [title, detail].filter((text): text is string => typeof text === 'string');
    return `<div class="${escaped(String(kind))}">${said.map((text) => `<p>${escaped(text)}</p>`).join('')}</div>`;
}

function blocks(read: unknown): string {
    const state: unknown = isDocument(read) ? Reflect.get(read, 'state') : undefined;
    const document: unknown = isDocument(read) ? Reflect.get(read, 'document') : undefined;
    if (state === 'read' && isRead(document)) {
        return `<p>${escaped(document.says)}</p>${document.blocks.map((written) => block(written)).join('')}`;
    }
    const why: unknown = isDocument(read) ? Reflect.get(read, 'why') : undefined;
    if (state === 'unread' && typeof why === 'string') {
        return `<p>It was not read: ${escaped(why)}.</p>`;
    }
    return '<p>The engine gave no document for it.</p>';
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

interface Drawing {
    ask: Ask;
    coded: Readonly<Record<string, CodedPage>>;
    entries: NavigationEntry[];
    name: string;
}

function body({ ask, coded, entries, name }: Drawing, page: Page): string {
    if (page.code === undefined) {
        const entry = entries.find((candidate) => candidate.label === page.title);
        return entry === undefined
            ? '<p>The tree names no page of that title.</p>'
            : blocks(ask(['pages', 'read', entry.page]));
    }
    const drawn = coded[page.code]?.draw(ask([...page.call.split('.'), name]));
    return drawn ?? `<p>This build has no code named ${escaped(page.code)}.</p>`;
}

/**
 * The window of one machine: its pages asked of the core. A page that says code is drawn by the body the list it is
 * handed gives under that name, none by default. A page of blocks is read through `pages.read`, under the name
 * its entry of the tree opens, and drawn as its sentence then, of each block, its kind, its title and its detail: the
 * specimen draws no more of a block. It knows no page and no body by name: what exists is what the program lists.
 */
export function machine(
    ask: Ask,
    name: string,
    coded: Readonly<Record<string, CodedPage>> = UNCODED,
): string {
    const listed = pagesOf(ask(['machines', 'show', name]));
    const entries = listed.some((page) => page.code === undefined)
        ? entriesOf(ask(['navigation', 'read']), name)
        : [];
    const drawing = { ask, coded, entries, name };
    const sections = listed.map(
        (page) =>
            `<section id="${escaped(page.id)}"><h2>${escaped(page.title)}</h2>${body(drawing, page)}</section>`,
    );
    return `<main class="machine">${sections.join('')}${running(ask)}</main>`;
}
