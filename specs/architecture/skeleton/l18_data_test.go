package skeleton_test

var fixturesL18 = []fixture{
	{data, "the JSON form drawn from the document of the UI", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/data/json.go"] = "package data\n\nimport _ \"spwn.sh/app/cli/presentation/ui\"\n"
	}, "`--json` serialises a drawing"},
	{data, "a drawing that is serialised", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"encoding/json\"\n"
	}, ""},
}
