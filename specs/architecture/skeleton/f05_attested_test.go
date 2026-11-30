package skeleton_test

import (
	"strings"
)

var fixturesF05 = []fixture{
	{attested, "a case no real run attested and no line lists", func(f map[string]string) {
		f[fakeCase] = fakeCaseSays
	}, fakeCase + ": a case no real run attested on ubuntu-24.04 nor on macos, and no line of " + fakePending + " lists it", "A case claims what no real system answered"},
	{attested, "a case edited by hand after its attestation", func(f map[string]string) {
		attestedOnEach(f)
		f[fakeRows] = attestation(strings.Replace(fakeCaseSays, "gpgsign true", "gpgsign false", 1), ubuntuImage)
	}, fakeCase + ": a case no real run attested on ubuntu-24.04, and no line of " + fakePending + " lists it", ""},
	{attested, "a case attested on one of the two systems that have its program", func(f map[string]string) {
		attestedOnEach(f)
		delete(f, fakeRowsMac)
	}, fakeCase + ": a case no real run attested on macos, and no line of " + fakePending + " lists it", "A case is attested on one system of two"},
	{attested, "a line a real run attested", func(f map[string]string) {
		attestedOnEach(f)
		f[fakePending] = "programs/git/cases/get.spec.yaml\n"
	}, fakePending + ": programs/git/cases/get.spec.yaml: attested by a real run on each system that has git, so its line leaves the list", ""},
	{attested, "a line with no case", func(f map[string]string) {
		f[fakePending] = "programs/git/cases/gone.spec.yaml\n"
	}, fakePending + ": programs/git/cases/gone.spec.yaml: no case has that path, so its line leaves the list", ""},
	{attested, "a line written twice", func(f map[string]string) {
		f[fakeCase] = fakeCaseSays
		f[fakePending] = "programs/git/cases/get.spec.yaml\nprograms/git/cases/get.spec.yaml\n"
	}, fakePending + ": programs/git/cases/get.spec.yaml: written twice", ""},
}
