import type { Provider } from '../../../contract/provider.ts';

// value: a script of the plugin's own, the manager of last resort: always on a machine, ranked after every other,
// its steps built from the body it fetched or the words it runs (`steps.ts`), never seen by a manager's list. A plan
// reads the path its `installed-if` names (`planning.ts`, `created`); the `installed-if: { script }` it answers is read by nothing until L5.
export const script: Provider = {
    always: true,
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
