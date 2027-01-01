import { graphite } from '@jterrazz/design/themes/graphite';

// invariant: Inspector values come from the roles referenced in the desktop CSS.
function theme(mode: 'dark' | 'light', block: string): Record<string, string> {
    const roles = new Map<string, string>();
    for (const [group, entries] of Object.entries(graphite[mode])) {
        for (const [name, value] of Object.entries(entries)) {
            const key = name.replaceAll(/[A-Z0-9]/gu, (letter) => `-${letter.toLowerCase()}`);
            roles.set(`--jd-${group}-${key}`, value);
        }
    }
    const values: Record<string, string> = {};
    for (const match of block.matchAll(/--(?<key>[\w-]+):\s*(?<value>[^;]+);/gsu)) {
        const { key, value } = match.groups ?? {};
        if (key === undefined || value === undefined) {
            continue;
        }
        const role = /^var\(\s*(?<role>--jd-[\w-]+)/u.exec(value)?.groups?.role;
        const resolved = role === undefined ? value.trim() : roles.get(role);
        if (resolved === undefined) {
            throw new Error(`Unknown Graphite role ${role}`);
        }
        values[key] = resolved;
    }
    return values;
}

// value: Vite and the design CLI read one palette even on a fresh checkout.
export function themeValues(css: string) {
    const day = /html:root\s*\{(?<day>[^}]*)\}/u.exec(css)?.groups?.day;
    const night = /html:root\[data-appearance=['"]night['"]\]\s*\{(?<night>[^}]*)\}/u.exec(css)
        ?.groups?.night;
    if (day === undefined || night === undefined) {
        throw new Error('Expected day and night tokens in float.css.');
    }
    return { light: theme('light', day), dark: theme('dark', day + night) };
}
