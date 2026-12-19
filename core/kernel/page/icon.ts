// value: the icon a face draws beside a page in its tree, of one closed list of generic shapes: each says what it
// looks like, never which part gave the page, so a part picks one and every face draws it the same.
export type Icon =
    | 'arrows'
    | 'checklist'
    | 'database'
    | 'grid'
    | 'key'
    | 'layers'
    | 'link'
    | 'plug'
    | 'pulse'
    | 'server'
    | 'shapes'
    | 'sun';

// value: every icon a face draws, sorted.
export const icons: readonly Icon[] = [
    'arrows',
    'checklist',
    'database',
    'grid',
    'key',
    'layers',
    'link',
    'plug',
    'pulse',
    'server',
    'shapes',
    'sun',
];
