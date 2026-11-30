package skeleton_test

import (
	"strings"
)

var fixturesL19 = []fixture{
	{enveloped, "a command line that declares no envelope", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, soundSlots, "", 1)
	}, "`--json` has no envelope"},
	{enveloped, "an envelope with a key it does not reserve", func(f map[string]string) {
		f["app/cli/messages.yaml"] = soundMessages + "    - {key: drawing, holds: 'The rows.'}\n"
	}, ""},
	{enveloped, "data that may be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'The document.'}", "holds: 'The document.', empty: true}", 1)
	}, ""},
	{enveloped, "a citation that may not be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, ", empty: true}", "}", 1)
	}, ""},
	{enveloped, "a machine that may not be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'The machine named.', empty: true}", "holds: 'The machine named.'}", 1)
	}, ""},
	{enveloped, "a command line that reserves no machine", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "    - {key: machine, holds: 'The machine named.', empty: true}\n", "", 1)
	}, "An answer redirected by `spwn use` does not say where it was answered"},
	{enveloped, "what answers `--json` and writes no machine", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tMachine  *string `json:\"machine\"`\n", "", 1)
	}, ""},
	{enveloped, "an envelope that leaves its machine out when it is empty", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "`json:\"machine\"`", "`json:\"machine,omitempty\"`", 1)
	}, "A reader of `--json` meets a key one day and not the next"},
	{enveloped, "an envelope that leaves its citation out until one is printed", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "`json:\"citation\"`", "`json:\"citation,omitzero\"`", 1)
	}, ""},
	{enveloped, "a key that does not say what it holds", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'Where it is read.'", "holds: ''", 1)
	}, ""},
	{enveloped, "what answers `--json` and writes no citation", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tCitation *int `json:\"citation\"`\n", "", 1)
	}, "The wire has no place for a citation"},
	{enveloped, "an answer written outside the envelope", func(f map[string]string) {
		f[envelopeFile] = soundEnvelope + "\nfunc answer() { writeJSON(j.Out, document) }\n"
	}, "`--json` has a path outside the envelope"},
	{enveloped, "an envelope that writes a key it does not reserve", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tCitation *int `json:\"citation\"`\n", "\tCitation *int `json:\"citation\"`\n\tDrawing  any  `json:\"drawing\"`\n", 1)
	}, ""},
	{enveloped, "a second place that encodes an answer", func(f map[string]string) {
		f[envelopeFile] = soundEnvelope + "\nfunc one() { json.NewEncoder(w) }\n\nfunc two() { json.NewEncoder(w) }\n"
	}, ""},
	{enveloped, "a second envelope, in the kernel", func(f map[string]string) {
		f["core/kernel/command/run.go"] = "package command\n\ntype envelope struct {\n\tData     any `json:\"data\"`\n\tCitation any `json:\"citation\"`\n}\n"
	}, "A second envelope answers `--json`"},
}
