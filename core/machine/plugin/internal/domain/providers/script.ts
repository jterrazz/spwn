import type { Provider } from '../../../contract/provider.ts';

// value: a script of the plugin's own, the manager of last resort: always on a machine, ranked after every other,
// its steps built from the body it fetched or the words it runs (`steps.ts`), and seen by the path it creates or the
// check it answers (ADR-021), never by a manager's list.
export const script: Provider = {
    can: { batch: false, behind: false, root: 'never', versions: 'latest' },
    detect: ['true'],
    key: 'script',
    one: 'script',
    rank: 90,
    records: true,
    runs: { os: ['linux', 'macos'] },
    says: 'a script',
    writes: [],
};
