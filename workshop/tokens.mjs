import { graphite } from '@jterrazz/design/themes/graphite';
import { readFileSync, writeFileSync } from 'node:fs';

const css = readFileSync(
    new URL('../packages/ui/components/package/src/graphite/float.css', import.meta.url),
    'utf8',
);
const [day, night] = css.split('}');

// invariant: the inspector starts from the same semantic values as the desktop.
function theme(mode, block) {
    const roles = Object.fromEntries(
        Object.entries(graphite[mode]).flatMap(([group, entries]) =>
            Object.entries(entries).map(([name, value]) => [
                `--jd-${group}-${name.replaceAll(/[A-Z0-9]/gu, (letter) => `-${letter.toLowerCase()}`)}`,
                value,
            ]),
        ),
    );
    return Object.fromEntries(
        Array.from(block.matchAll(/--(?<key>[\w-]+):\s*(?<value>[^;]+);/gsu), ([_, key, text]) => {
            const role = /^var\(\s*(?<role>--jd-[\w-]+)/u.exec(text)?.groups?.role;
            if (role && !(role in roles)) {
                throw new Error(`Unknown Graphite role ${role}`);
            }
            return [key, role ? String(roles[role]) : text.trim()];
        }),
    );
}
const themes = { light: theme('light', day), dark: theme('dark', day + night) };
writeFileSync(
    new URL('src/themes.ts', import.meta.url),
    `// value: derived from Graphite by tokens.mjs\nexport const themes = ${JSON.stringify(
        themes,
        null,
        4,
    )};\n`,
);
