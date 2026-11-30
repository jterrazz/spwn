package skeleton_test

import (
	"strings"
)

var fixturesF01 = []fixture{
	{unproved, "a composition root that links a stand-in of a neighbour", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/core/machine/machine/specs/standin\"\n"
	}, "Product code links a stand-in"},
	{unproved, "the value of an extension that links its fake", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = strings.Replace(accountsValue, "internal/infrastructure/local", "specs/fake", 1)
	}, ""},
	{unproved, "an adapter that imports the suite of its contract outside its test", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board/specs/gatewaytest\"\n"
	}, ""},
	{unproved, "a face of the program that imports the suite of the API", func(f map[string]string) {
		f["app/cli/main.go"] = "package main\n\nimport _ \"spwn.sh/core/engine/specs/extensiontest\"\n"
	}, ""},
	{unproved, "product code that imports the fake of the extension named as the marker", func(f map[string]string) {
		markerNamed(f)
		f["app/program.go"] = "package app\n\nimport (\n\t_ \"spwn.sh/core\"\n\t_ \"spwn.sh/extensions/specs/specs/fake\"\n\t_ \"spwn.sh/primitives/board\"\n)\n"
	}, ""},
}
