package skeleton_test

import (
	"strings"
)

var fixturesL19 = []fixture{
	{enveloped, "a command line that declares no envelope", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, soundSlots, "", 1)
	}, "app/cli/messages.yaml: the envelope of `--json` holds the keys []", "`--json` has no envelope"},
	{enveloped, "an envelope with a third key", func(f map[string]string) {
		f["app/cli/messages.yaml"] = soundMessages + "    - {key: drawing, holds: 'The rows.'}\n"
	}, "app/cli/messages.yaml: the envelope of `--json` holds the keys [data citation drawing]", ""},
	{enveloped, "data that may be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'The document.'}", "holds: 'The document.', empty: true}", 1)
	}, "app/cli/messages.yaml: the key `data` of the envelope says it may be empty: true", ""},
	{enveloped, "a citation that may not be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, ", empty: true}", "}", 1)
	}, "app/cli/messages.yaml: the key `citation` of the envelope says it may be empty: false", ""},
	{enveloped, "a key that does not say what it holds", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'Where it is read.'", "holds: ''", 1)
	}, "app/cli/messages.yaml: the key `citation` of the envelope does not say what it holds", ""},
	{enveloped, "what answers `--json` and writes no citation", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tCitation *int `json:\"citation\"`\n", "", 1)
	}, "app/cli/infrastructure/outbound/data: writes no key `citation`", "The wire has no place for a citation"},
	{enveloped, "an answer written outside the envelope", func(f map[string]string) {
		f[envelopeFile] = soundEnvelope + "\nfunc answer() { writeJSON(j.Out, document) }\n"
	}, "app/cli/infrastructure/outbound/data: writes `document` as JSON outside the envelope", "`--json` has a path outside the envelope"},
	{enveloped, "an envelope that writes a third key", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tCitation *int `json:\"citation\"`\n", "\tCitation *int `json:\"citation\"`\n\tDrawing  any  `json:\"drawing\"`\n", 1)
	}, "app/cli/infrastructure/outbound/data: its envelope writes the keys [data citation drawing]", ""},
	{enveloped, "a second place that encodes an answer", func(f map[string]string) {
		f[envelopeFile] = soundEnvelope + "\nfunc one() { json.NewEncoder(w) }\n\nfunc two() { json.NewEncoder(w) }\n"
	}, "app/cli/infrastructure/outbound/data: encodes JSON in 2 places", ""},
	{enveloped, "a second envelope, in the kernel", func(f map[string]string) {
		f["core/kernel/command/run.go"] = "package command\n\ntype envelope struct {\n\tData     any `json:\"data\"`\n\tCitation any `json:\"citation\"`\n}\n"
	}, "core/kernel/command/run.go: declares an envelope of `--json`", "A second envelope answers `--json`"},
}
