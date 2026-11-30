package skeleton_test

var fixturesF02 = []fixture{
	{marked, "a fake among the adapters", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/fake/fake.go"] = "package fake\n"
	}, "primitives/board/internal/infrastructure/fake: a folder of test-only code outside a `specs` folder", "A fake sits among the adapters"},
	{marked, "a stand-in at the root of a brick", func(f map[string]string) {
		f["core/machine/machine/standin/standin.go"] = "package standin\n"
	}, "core/machine/machine/standin: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a suite beside the gateway it proves, which a test alone imports", func(f map[string]string) {
		f["primitives/board/internal/application/gateway/gatewaytest/messages.go"] = "package gatewaytest\n"
		f["primitives/board/internal/infrastructure/files/files_test.go"] = "package files_test\n\nimport _ \"spwn.sh/primitives/board/internal/application/gateway/gatewaytest\"\n"
	}, "primitives/board/internal/application/gateway/gatewaytest: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a suite at the root of the API, which a proof alone imports", func(f map[string]string) {
		f["core/extension/extensiontest/suite.go"] = "package extensiontest\n"
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport _ \"spwn.sh/core/extension/extensiontest\"\n"
	}, "core/extension/extensiontest: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a suite whose folder is named otherwise", func(f map[string]string) {
		f["primitives/board/internal/domain/checks/checks.go"] = "package boardtest\n"
		f["primitives/board/internal/domain/board_test.go"] = "package domain_test\n\nimport _ \"spwn.sh/primitives/board/internal/domain/checks\"\n"
	}, "primitives/board/internal/domain/checks: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a fake at the root of the extension named as the marker", func(f map[string]string) {
		markerNamed(f)
		f["extensions/specs/fake/fake.go"] = "package fake\n"
	}, "extensions/specs/fake: a folder of test-only code outside a `specs` folder", ""},
}
