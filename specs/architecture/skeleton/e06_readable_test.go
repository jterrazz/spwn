package skeleton_test

import (
	"strings"
)

var fixturesE06 = []fixture{
	{readable, "a function that builds a failure", func(f map[string]string) {
		f[goneFile] = "package contract\n\nfunc gone(name string) failure.Mode {\n\treturn failure.Mode{Code: \"machines.gone\", Type: failure.Refused, When: \"the machine is gone\", Repair: \"list them\"}\n}\n"
	}, "core/machine/machine/contract/errors.go: gone answers a failure", "A failure is built by a function"},
	{readable, "a failure written by position", func(f map[string]string) {
		f[goneFile] = "package contract\n\nvar Gone = failure.Mode{\"machines.gone\", failure.Refused, \"the machine is gone\", \"list them\"}\n"
	}, "core/machine/machine/contract/errors.go: declares a failure by position", ""},
	{readable, "a failure whose sentence is computed", func(f map[string]string) {
		f[goneFile] = strings.Replace(gone, "\"the machine is gone\"", "\"the machine \" + name + \" is gone\"", 1)
	}, "core/machine/machine/contract/errors.go: the failure machines.gone does not hold its sentence", "A failure hides its sentence"},
	{readable, "a failure that does not say its type", func(f map[string]string) {
		f[goneFile] = strings.Replace(gone, "\tType:   failure.Refused,\n", "", 1)
	}, "core/machine/machine/contract/errors.go: the failure machines.gone does not say its type", ""},
	{readable, "a failure declared twice", func(f map[string]string) {
		f[goneFile] = gone
		f["core/machine/setting/contract/errors.go"] = gone
	}, "core/machine/setting/contract/errors.go: declares the failure machines.gone, which core/machine/machine/contract/errors.go declares already", ""},
	{readable, "a finding whose sentence is formed elsewhere", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar expired = extension.Finding{Says: says, Repair: \"sign in\"}\n"
	}, "extensions/accounts/internal/application/signins.go: forms the sentence of a finding elsewhere", "A finding hides its sentence"},
}
