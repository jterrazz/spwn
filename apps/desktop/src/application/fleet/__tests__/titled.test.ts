import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { failing, looksSecret, settingTitle, TITLES } from '../titled.ts';

const STORE = new URL('../../../../../../store/', import.meta.url);

const read = (path: string): string => readFileSync(new URL(path, STORE), 'utf8');

const SHIPPED = readdirSync(new URL('machines/plugins/', STORE))
    .filter((file) => file.endsWith('.yaml'))
    .flatMap((file) => {
        const [, checks = ''] = read(`machines/plugins/${file}`).split(/^checks:$/mu);
        const [own = ''] = checks.split(/^\S/mu);
        return [...own.matchAll(/^ {4}- name: ['"]?(?<name>[a-z0-9-]+)/gmu)].map(
            ({ groups }) => groups?.name ?? '',
        );
    });

const PLUGINS = new Set(
    [...read('titles.yaml').matchAll(/^ {4}(?<id>[a-z0-9-]+): /gmu)].map(
        ({ groups }) => groups?.id ?? '',
    ),
);

// value: forty hexadecimal signs: a commit's name, or a key.
const HEX = `${'3f2a9c'.repeat(6)}b01d`;

describe('titled', () => {
    test('every check the store ships has a title, from its plugin or from here, and never two', () => {
        // Given - the checks of every plugin of the store, and the plugins it titles
        const untitled = SHIPPED.filter((name) => !PLUGINS.has(name));

        // Then - the rest are titled here, and nothing else is
        expect(SHIPPED.length).toBeGreaterThan(untitled.length);
        expect([...TITLES.keys()].toSorted()).toStrictEqual(untitled.toSorted());
    });

    test.each([
        ['Clock check', true, 'the clock check fails'],
        ['Clock check', false, 'The clock check fails'],
        ['Claude sign-in', true, 'the Claude sign-in check fails'],
        ['OCR engine', true, 'the OCR engine check fails'],
    ])('the check « %s » that fails, after a machine: %s', (title, inside, said) => {
        // Given - a title, after a machine or alone
        // Then - its sentence, a name keeping its capital
        expect(failing(title, inside)).toBe(said);
    });

    test.each([
        ['timezone', 'Time zone'],
        ['restart-after-power-cut', 'Restart after power cut'],
    ])('the setting %s is said « %s »', (name, title) => {
        // Given - the key of a setting
        // Then - a person's words for it
        expect(settingTitle(name)).toBe(title);
    });

    test.each([
        ['npm-token', 'x', true],
        ['endpoint', `sk-${'a1'.repeat(10)}`, true],
        ['endpoint', `ghp_${'a1'.repeat(18)}`, true],
        ['endpoint', `npm_${'a1'.repeat(18)}`, true],
        ['endpoint', `AKIA${'A1'.repeat(8)}`, true],
        ['endpoint', 'a1'.repeat(14), true],
        ['endpoint', `${'a1/B'.repeat(10)}==`, true],
        ['endpoint', 'https://user:password@example.org/feed', true],
        ['identity', ['-----BEGIN OPENSSH', 'PRIVATE', 'KEY-----'].join(' '), true],
        ['endpoint', ['wJalrXUtnFEMI/K7', 'MDENG/bPxRfiCY', 'EXAMPLEKEY'].join(''), true],
        ['endpoint', 'qZrTbNwKxLpVdGhJmCsFyRtB', true],
        ['endpoint', 'qzrtbnwkxlpvdghjmcsfyrtb', true],
        ['endpoint', 'Tr0ub4dor&3', true],
        ['wifi-pin', '4821', true],
        ['db-pass', 'horse', true],
        ['pinned-apps', 'Safari Mail', false],
        ['revision', HEX, false],
        ['base-commit', HEX, false],
        ['image-digest', HEX, false],
        ['sha', HEX, false],
        ['checksum', HEX, false],
        ['endpoint', HEX, true],
        ['shared', HEX, true],
        ['commit-token', HEX, true],
        ['endpoint', 'P@ssw0rd2026', true],
        ['wifi-pin-code', '4821', true],
        ['pin-version', '4', false],
        ['pass-through', 'on', false],
        ['pin-version', `sk-${'a1'.repeat(10)}`, true],
        ['contact', 'Jane.Doe2@Example.org', false],
        ['endpoint', '3f2a9c'.repeat(8), true],
        ['folder', 'projects/client2026archive01/notes', false],
        ['timezone', 'America/Argentina/Buenos_Aires', false],
        ['image', 'https://example.org:8443/images/ubuntu.img', false],
        ['terminal', 'ghostty', false],
        ['terminal', 'GHOSTTY', false],
        ['registry', 'npm', false],
        ['locale', 'sk_SK.UTF-8', false],
        ['hostname', 'strand-mini-workbenches-01', false],
        ['authorized-key', 'laptop', false],
        ['authorized-key', '~/.ssh/strand_ed25519_2026.pub', false],
        ['private-key', '~/.ssh/id_ed25519', false],
        ['folder', '/Users/jane/projects/client2026archive01', false],
        ['folder', 'projects/client2026archive01/notes', false],
        ['timezone', 'America/Argentina/Buenos_Aires', false],
        ['disk-image', 'https://example.org/images/ubuntu.img', false],
        ['endpoint', 'https://example.org:8443/a@b', false],
    ])('whether %s at %s is a secret', (name, value, secret) => {
        // Given - a setting and its value
        // Then - hidden by its name or by its shape, and nothing else
        expect(looksSecret(name, value)).toBe(secret);
    });
});
