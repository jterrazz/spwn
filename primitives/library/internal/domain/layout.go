package domain

import (
	"fmt"

	"go.yaml.in/yaml/v3"
)

// value: one file of a source, found by its kind and its name: `<folder>/<base>.yaml`.
type Entry struct {
	Kind Kind
	Base string
}

func (e Entry) File() string { return e.Kind.Folder + "/" + e.Base + ".yaml" }

// value: what is wrong in a source, said of one file.
type Fault struct {
	File string
	Says string
}

func (f Fault) String() string { return f.File + ": " + f.Says }

// value: the keys under which a file of the Library names another, each a name or a list of names.
var naming = []string{"extends", "image", "packs", "plugins", "requires", "template", "templates"}

// invariant: a file says its kind at its head, the one of its folder, with no `name:` and no `format:`, and every
// name it gives is a name of the Library.
func Judged(kind Kind, raw []byte) []string {
	var document map[string]any
	if err := yaml.Unmarshal(raw, &document); err != nil {
		return []string{"it is no YAML: " + err.Error()}
	}
	var says []string
	written, _ := document["kind"].(string)
	switch said, isRetired := Retired[written]; {
	case written == "":
		says = append(says, fmt.Sprintf("it has no `kind`: a file of %s opens with `kind: %s`", kind.Folder, kind.Word))
	case isRetired:
		says = append(says, fmt.Sprintf("`kind: %s` is no kind now: %s", written, said))
	case written != kind.Word:
		says = append(says, fmt.Sprintf("it says `kind: %s`, and a file of %s says `kind: %s`", written, kind.Folder, kind.Word))
	}
	if _, named := document["name"]; named {
		says = append(says, "`name` is no key of a file of the Library: it is named by its file, so remove the line")
	}
	if _, formatted := document["format"]; formatted {
		says = append(says, "`format` is no key of a file of the Library: a file says its kind and no number, so remove the line")
	}
	if _, kits := document["kits"]; kits {
		says = append(says, "`kits` is no key now: a kit is a plugin pack, so write `packs`")
	}
	for _, reference := range References(raw) {
		if _, err := Named(reference); err != nil {
			says = append(says, fmt.Sprintf("names `%s`, which is no name of the Library: a bare name for a file of yours, `'@spwn/<name>'` for one that ships, `'@<source>/<name>'` for a shared one", reference))
		}
	}
	return says
}

// value: every name a file gives another, in the order its keys are listed, each as it is written.
func References(raw []byte) []string {
	var document map[string]any
	if yaml.Unmarshal(raw, &document) != nil {
		return nil
	}
	var names []string
	for _, key := range naming {
		switch value := document[key].(type) {
		case string:
			names = append(names, value)
		case []any:
			for _, item := range value {
				if name, isText := item.(string); isText {
					names = append(names, name)
				}
			}
		}
	}
	return names
}

// value: the one sentence a file of the Library gives about itself, its summary.
func Summary(raw []byte) string {
	var document struct {
		Summary string `yaml:"summary"`
	}
	_ = yaml.Unmarshal(raw, &document)
	return document.Summary
}
