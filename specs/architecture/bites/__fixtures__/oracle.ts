import type { Fixture } from '../../__setup__/bites.ts';

const outside =
    'a file of Go outside __legacy__/: the Go is the oracle, frozen in __legacy__/go, and the root is the port';

export const fixturesI27: readonly Fixture[] = [
    {
        rule: 'I-27',
        breaks: 'a file of Go in a brick of the port',
        patch: { 'primitives/board/helpers/x.go': 'package helpers\n' },
        says: [`primitives/board/helpers/x.go: ${outside}`],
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
];
