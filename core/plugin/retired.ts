import { retired as said } from '../kernel/schema/schema.ts';
import type { Hint } from '../kernel/schema/schema.ts';

// value: the keys a manifest no longer has, said out of kindness to whoever still writes one: each is the words of
// a refusal, and nothing here is read, converted or kept alive.
// invariant: this file is the only place of the folder that names an old shape, and it holds this list alone.
export const retired: readonly Hint[] = [
    said('manifest', 'a plugin says its kind and no number, so remove the line'),
    said('name', 'a plugin is named by its file, `<name>.yaml`, so remove the line'),
    said(
        'app.methods',
        'an app names itself once per manager under `from:`, `from: { brew: ripgrep, apt: [ripgrep] }`, and a folder the system holds it in under `present: { paths: [...] }`',
    ),
    said('app.installs', 'a plugin that brings a manager says so as `manager: { keys: [...] }`'),
];
