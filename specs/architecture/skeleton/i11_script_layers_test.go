package skeleton_test

var fixturesI11 = []fixture{
	{scriptLayers, "a TypeScript contract that imports its domain", func(f map[string]string) {
		f["primitives/spec/package/src/contract/finding.ts"] = "import { rule } from '../internal/domain/rule';\n"
	}, "primitives/spec/package/src/contract/finding.ts: imports internal/domain: a layer imports only the layers before it", ""},
	{scriptLayers, "a TypeScript domain that reads a file", func(f map[string]string) {
		f["primitives/spec/package/src/internal/domain/rule.ts"] += "import { readFileSync } from 'node:fs';\n"
	}, "primitives/spec/package/src/internal/domain/rule.ts: imports node:fs: a contract and a domain do no I/O", ""},
	{scriptLayers, "TypeScript code outside every layer", func(f map[string]string) {
		f["primitives/spec/package/src/helpers/x.ts"] = "export const x = 1;\n"
	}, "primitives/spec/package/src/helpers/x.ts: in no layer of the brick", ""},
}
