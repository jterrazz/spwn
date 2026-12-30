import type { Step } from '../../../../kernel/step/step.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import type { Method } from '../domain/method.ts';
import type { Needing } from '../domain/permitted.ts';
import type { Why } from '../domain/reasons.ts';

// value: a plugin of a plan, read: its manifest, the method chosen for the machine, when it has an app, the digest of
// what the Library gave, which the owner consents to, and, for an item kept by the manager that installed it, the
// manager the policy now picks (`moves`) and what in the policy forbids the one it is kept by (`forbidden`); and the
// copy its shells find that Spwn did not install, which stays as it is (`theirs`).
export type Chosen = {
    readonly name: string;
    readonly manifest: Manifest;
    readonly method: Method | undefined;
    readonly runs: string;
    readonly source: string;
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
    readonly theirs?: string | undefined;
};

// value: a name a step asks its manager for, the way it asks it by, and the version the plan named it at.
export type Exact = { readonly name: string; readonly version: string; readonly way: string };

// value: a name a step asks a manager that an earlier step of the same plan installs: the way it asks it by, and the
// step that asks it at the version the manager answers once it is installed.
export type Later = {
    readonly name: string;
    readonly way: string;
    readonly build: (version: string) => Step;
};

// value: a copy an update leaves, by the plugin that names it and its manager, and why.
export type LeftCopy = {
    readonly name: string;
    readonly plugin: string;
    readonly way: string;
    readonly why: Why;
};

// value: a package a removal leaves, and whether it is a copy a move left by another manager.
export type Left = LeftCopy & { readonly moved?: true };

// value: a package step carries its planned version and the copies to check before a removal.
export type Act = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    // value: the whole address its step fetches from, which no answer repeats.
    readonly from?: string | undefined;
    readonly exact?: Exact;
    readonly fresh?: boolean;
    readonly taking?: {
        readonly record: Install;
        readonly names: readonly string[];
        // value: the packages apt takes with them, which their install brought.
        readonly along?: readonly string[];
        // value: the copy that takes its place, which has to stand when this one goes.
        readonly instead?: { readonly way: string; readonly names: readonly string[] };
    };
    readonly later?: Later;
    readonly refreshes?: true;
    readonly changed?: string;
    readonly data?: true;
    readonly daytime?: string;
};

export type Planned = {
    readonly acts: readonly Act[];
    readonly records: readonly Install[];
    readonly needed: readonly string[];
    readonly notices: readonly Notice[];
    // value: the notices of the copies of a person an install replaces or takes into use, which its answer says too.
    readonly besides?: readonly Notice[] | undefined;
    // value: the plugins it was asked for whose command a file Spwn did not install holds.
    readonly taken?: readonly Notice[] | undefined;
    // value: the notices of what stands in the place of what a tool needs or gives, which its answer says too.
    readonly stands?: readonly Notice[] | undefined;
    // value: the tools already there that no record names, which the plan leaves.
    readonly seen?: readonly LeftCopy[];
    // value: the plugins it installs whose app needs what only a person allows.
    readonly allows?: readonly Needing[];
    // value: the commands each plugin of the plan gives, by its name.
    readonly provides?: ReadonlyMap<string, readonly string[]>;
    // value: the plugins a removal leaves whole, with their records, since their managers cannot say what they hold.
    readonly mute?: readonly Notice[];
    // value: those of them a plugin that stays needs.
    readonly wanted?: readonly Notice[];
};

// value: a sentence of a plan, and the plugin it is about, empty when it is about the whole plan.
export type Notice = { readonly plugin: string; readonly says: string };
