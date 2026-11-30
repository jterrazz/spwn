package skeleton_test

var fixturesL18 = []fixture{
	{data, "the JSON form drawn from the document of the UI", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/data/json.go"] = "package data\n\nimport _ \"spwn.sh/app/cli/presentation/ui\"\n"
	}, "app/cli/infrastructure/outbound/data/json.go: imports app/cli/presentation/ui: `--json` is the document a call answered, written as it is, and never a drawing of it", "`--json` serialises a drawing"},
	{data, "a drawing that is serialised", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"encoding/json\"\n"
	}, "app/cli/presentation/ui/table.go: imports encoding/json: a drawing is never serialised; `--json` is the data", ""},
}
