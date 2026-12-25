import { effect, maybe, object, optional, pattern, string } from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { reference } from './words.ts';

// value: the plugin that brings a browser to a machine, by its system.
type Browser = { readonly 'linux-arm64'?: string; readonly macos?: string };

// value: what a plugin runs on that another gives: the oldest Node, and a browser.
export type Needs = { readonly browser?: Browser; readonly node?: string };

const version: Type<string> = string(
    pattern('^[0-9]+[.][0-9]+[.][0-9]+$', 'a whole version, three numbers such as `22.19.0`'),
);

const browser: Type<Browser> = object(
    'a browser',
    'The plugin that brings a browser to a machine, by its system. On a system with no key, the notice says to install Google Chrome or Chromium.',
    {
        'linux-arm64': optional(reference, 'The plugin that brings one to a Linux on ARM.', effect),
        macos: optional(reference, 'The plugin that brings one to a Mac.', effect),
    },
);

export const needs: Type<Needs> = object(
    'a need',
    'What a plugin runs on that another plugin gives.',
    {
        browser: optional(
            maybe(browser),
            'Set it when the command drives a browser and brings none: its install says so at the end where none is found, with the command that adds one.',
            effect,
        ),
        node: optional(
            version,
            'The oldest Node.js its command runs on, the one the `engines` of its own package names.',
            effect,
        ),
    },
);
