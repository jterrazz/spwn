import type { Fixture } from '../../__setup__/bites.ts';

const outside =
    'a file of Go: the Go oracle is deleted, kept by the tag legacy-go, and the tree is TypeScript';
const drafted =
    'a module of Go among the drafts: a draft is reading, never a module that builds, so it holds no go.mod, go.sum or go.work';

export const fixturesI27: readonly Fixture[] = [
    {
        rule: 'I-27',
        breaks: 'a file of Go in a brick of the port',
        patch: { 'primitives/board/helpers/x.go': 'package helpers\n' },
        says: [`primitives/board/helpers/x.go: ${outside}`],
    },
    {
        rule: 'I-27',
        breaks: 'a file of Go where the oracle stood',
        patch: { '__legacy__/go/core/kernel/call/call.go': 'package call\n' },
        says: [`__legacy__/go/core/kernel/call/call.go: ${outside}`],
    },
    {
        rule: 'I-27',
        breaks: 'a file of Go at the root',
        patch: { 'main.go': 'package main\n' },
        says: [`main.go: ${outside}`],
    },
    {
        rule: 'I-27',
        breaks: 'a module, its sums and a workspace of Go at the root',
        patch: {
            'go.mod': 'module spwn.sh\n',
            'go.sum': 'golang.org/x/sys v0.1.0 h1:\n',
            'go.work': 'go 1.27\n',
        },
        says: [`go.mod: ${outside}`, `go.sum: ${outside}`, `go.work: ${outside}`],
    },
    {
        rule: 'I-27',
        breaks: 'a module of Go among the drafts',
        patch: {
            '__drafts__/go/core/agent/go.mod': 'module spwn.sh\n',
            '__drafts__/go/core/agent/go.sum': 'golang.org/x/sys v0.1.0 h1:\n',
        },
        says: [
            `__drafts__/go/core/agent/go.mod: ${drafted}`,
            `__drafts__/go/core/agent/go.sum: ${drafted}`,
        ],
    },
];
