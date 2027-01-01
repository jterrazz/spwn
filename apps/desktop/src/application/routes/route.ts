export type Query = Readonly<Record<string, string>>;

type Filtered = 'build' | 'journal' | 'library' | 'machines' | 'overview';

export type Route =
    | { readonly id: string; readonly page: 'extension' | 'machinefile' }
    | { readonly machine: string; readonly page: 'machine'; readonly tab: string }
    | { readonly page: Filtered; readonly query: Query }
    | {
          readonly page:
              | 'compose'
              | 'devices'
              | 'extensions'
              | 'health'
              | 'images'
              | 'rules'
              | 'settings';
      };

export type Page = Route['page'];

export type Parsed = { readonly moved: boolean; readonly route: Route };

// value: the filters each list reads, in the order its address writes them.
const FILTERS: Readonly<Record<Filtered, readonly string[]>> = {
    build: ['q', 'sector', 'tag'],
    journal: ['machine', 'rule', 'result', 'night'],
    library: ['q', 'sector', 'tag'],
    machines: ['q', 'state', 'checks', 'host', 'check'],
    overview: ['calm'],
};

export const HOME: Route = { page: 'overview', query: {} };

type Reader = (segments: readonly string[], raw: URLSearchParams) => Route | undefined;

const PLAIN: ReadonlySet<string> = new Set(['devices', 'extensions', 'settings', 'compose']);

const SUBPAGES: ReadonlySet<string> = new Set(['health', 'rules']);

function isPlain(
    word: string | undefined,
): word is 'compose' | 'devices' | 'extensions' | 'settings' {
    return word !== undefined && PLAIN.has(word);
}

function isSubpage(word: string | undefined): word is 'health' | 'rules' {
    return word !== undefined && SUBPAGES.has(word);
}

function kept(page: Filtered, raw: URLSearchParams): Query {
    const query: Record<string, string> = {};
    for (const key of FILTERS[page]) {
        const value = raw.get(key);
        if (value !== null && value !== '') {
            query[key] = value;
        }
    }
    return query;
}

function decoded(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

const lists: Reader = ([head, ...rest], raw) =>
    rest.length === 0 &&
    (head === 'build' || head === 'overview' || head === 'machines' || head === 'journal')
        ? { page: head, query: kept(head, raw) }
        : undefined;

const subpages: Reader = ([head, second, ...rest]) =>
    head === 'overview' && rest.length === 0 && isSubpage(second) ? { page: second } : undefined;

const library: Reader = ([head, second, ...rest], raw) => {
    if (head !== 'library' || second === undefined || rest.length > 0) {
        return;
    }
    if (second === 'gallery') {
        return { page: 'library', query: kept('library', raw) };
    }
    return second === 'images' ? { page: 'images' } : { id: second, page: 'machinefile' };
};

const extension: Reader = ([head, second, ...rest]) =>
    head === 'extensions' && second !== undefined && rest.length === 0
        ? { id: second, page: 'extension' }
        : undefined;

const machine: Reader = ([head, second, third, ...rest]) =>
    head === 'machine' && second !== undefined && third !== undefined && rest.length === 0
        ? { machine: second, page: 'machine', tab: third }
        : undefined;

const plain: Reader = ([head, ...rest]) =>
    rest.length === 0 && isPlain(head) ? { page: head } : undefined;

// value: the short forms, each landed on the page it stands for.
const bareLibrary: Reader = ([head, ...rest], raw) =>
    head === 'library' && rest.length === 0
        ? { page: 'library', query: kept('library', raw) }
        : undefined;

const bareMachine: Reader = ([head, second, ...rest]) =>
    head === 'machine' && second !== undefined && rest.length === 0
        ? { machine: second, page: 'machine', tab: 'overview' }
        : undefined;

const READERS: readonly Reader[] = [
    lists,
    subpages,
    library,
    extension,
    machine,
    plain,
    bareLibrary,
    bareMachine,
];

function routed(segments: readonly string[], raw: URLSearchParams): Route {
    for (const read of READERS) {
        const route = read(segments, raw);
        if (route !== undefined) {
            return route;
        }
    }
    return HOME;
}

export function parsed(hash: string): Parsed {
    const bare = hash.replace(/^#?\/?/u, '');
    const cut = bare.indexOf('?');
    const where = cut === -1 ? bare : bare.slice(0, cut);
    const raw = new URLSearchParams(cut === -1 ? '' : bare.slice(cut + 1));
    const segments = where === '' ? [] : where.split('/').map(decoded);
    const route = routed(segments, raw);
    return { moved: address(route) !== `#/${bare}`, route };
}

export function path(route: Route): string {
    const at = encodeURIComponent;
    switch (route.page) {
        case 'overview':
        case 'machines':
        case 'journal': {
            return route.page;
        }
        case 'library': {
            return 'library/gallery';
        }
        case 'health':
        case 'rules': {
            return `overview/${route.page}`;
        }
        case 'images': {
            return 'library/images';
        }
        case 'machinefile': {
            return `library/${at(route.id)}`;
        }
        case 'extension': {
            return `extensions/${at(route.id)}`;
        }
        case 'machine': {
            return `machine/${at(route.machine)}/${at(route.tab)}`;
        }
        default: {
            return route.page;
        }
    }
}

export function address(route: Route): string {
    if (!('query' in route)) {
        return `#/${path(route)}`;
    }
    const query = new URLSearchParams();
    for (const key of FILTERS[route.page]) {
        const value = route.query[key];
        if (value !== undefined && value !== '') {
            query.set(key, value);
        }
    }
    const written = query.toString();
    return `#/${path(route)}${written === '' ? '' : `?${written}`}`;
}

export function tabOf(tab: string, tabs: readonly string[]): string {
    return tabs.includes(tab) ? tab : 'overview';
}
