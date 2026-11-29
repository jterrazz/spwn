package configuration

import (
	"fmt"
	"reflect"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/core/kernel/failure"
)

// value: the configuration is how the PROGRAM runs: where it finds what it needs, how much it says. It is read once,
// when the program starts, from the defaults its units declare, then one file, then the environment.
// invariant: it is not a setting, which is a state of the owner's machine, nor a key of a Machinefile, which is what
// a machine should be.

// value: one key of a section: its name, the kind of its value, what it is when nothing says otherwise.
type Key struct {
	Name    string
	Kind    string
	Default string
	Summary string
	// invariant: a secret has no default, is never printed, and never leaves the program.
	Secret bool
}

// value: the section of one unit: every key it reads, declared by the unit and by nobody else.
type Section struct {
	Name    string
	Summary string
	Keys    []Key
}

// value: the values of one section, checked against its declaration: what a unit is handed, and all it is handed.
type Values map[string]string

// value: where values come from, above the defaults: the sections of one file, and the variables of the environment.
type Source struct {
	File     map[string]map[string]string
	Variable func(name string) (string, bool)
}

var Refused = failure.Mode{
	Code:   "configuration.refused",
	Type:   failure.Refused,
	When:   "the configuration of the program names a key nothing declares, or gives one a value of another kind",
	Repair: "run `engine configuration` to read the keys, then correct the file or the variable",
}

var kinds = map[reflect.Kind]string{reflect.String: "text", reflect.Int: "number", reflect.Bool: "yes-or-no"}

// value: a section declared by its shape: one field per key, named by its `json` tag, described by `help`, with its
// `default` and whether it is a `secret`.
func Declare[Shape any](name, summary string) Section {
	section := Section{Name: name, Summary: summary}
	shape := reflect.TypeFor[Shape]()
	for i := range shape.NumField() {
		field := shape.Field(i)
		section.Keys = append(section.Keys, Key{
			Name:    field.Tag.Get("json"),
			Kind:    kinds[field.Type.Kind()],
			Default: field.Tag.Get("default"),
			Summary: field.Tag.Get("help"),
			Secret:  field.Tag.Get("secret") == "true",
		})
	}
	return section
}

// invariant: a declaration is whole or refused: every key has a name, a kind the configuration knows and a
// sentence, a default of its own kind, and a secret has no default.
func (s Section) Sound() error {
	for _, key := range s.Keys {
		switch {
		case key.Name == "" || key.Kind == "" || key.Summary == "":
			return fmt.Errorf("the section %s has a key with no name, no sentence, or a kind that is not text, a number or yes-or-no", s.Name)
		case key.Secret && key.Default != "":
			return fmt.Errorf("%s.%s is a secret, and a secret has no default", s.Name, key.Name)
		case key.accepts(key.Default) != nil && key.Default != "":
			return fmt.Errorf("%s.%s has a default that is not %s", s.Name, key.Name, key.Kind)
		}
	}
	return nil
}

// value: the one variable of the environment that sets a key, the same rule for every unit.
func (s Section) Variable(key string) string {
	return strings.ToUpper(strings.ReplaceAll("spwn_"+s.Name+"_"+key, "-", "_"))
}

func (k Key) accepts(value string) error {
	var err error
	switch k.Kind {
	case "number":
		_, err = strconv.Atoi(value)
	case "yes-or-no":
		_, err = strconv.ParseBool(value)
	}
	if err != nil {
		return fmt.Errorf("%q is not a %s", value, k.Kind)
	}
	return nil
}

// invariant: the configuration is resolved once, whole or not at all: defaults, then the file, then the environment.
// A section or a key of the file that nothing declares is refused, and so is a value of another kind, in a sentence
// that names the key and where its value came from.
func Resolve(sections []Section, source Source) (map[string]Values, error) {
	resolved := map[string]Values{}
	for name, keys := range source.File {
		at := slices.IndexFunc(sections, func(s Section) bool { return s.Name == name })
		if at < 0 {
			return nil, Refused.Of("the file has a section `" + name + "`, which no unit of this build declares")
		}
		for key := range keys {
			if !slices.ContainsFunc(sections[at].Keys, func(k Key) bool { return k.Name == key }) {
				return nil, Refused.Of("the file sets `" + name + "." + key + "`, a key its section does not declare")
			}
		}
	}
	for _, section := range sections {
		values := Values{}
		for _, key := range section.Keys {
			value, from := key.Default, "its default"
			if written, set := source.File[section.Name][key.Name]; set {
				value, from = written, "the file"
			}
			if source.Variable != nil {
				if given, set := source.Variable(section.Variable(key.Name)); set {
					value, from = given, "the variable "+section.Variable(key.Name)
				}
			}
			if err := key.accepts(value); err != nil && value != "" {
				return nil, Refused.Of(fmt.Sprintf("%s.%s, from %s: %v", section.Name, key.Name, from, err))
			}
			values[key.Name] = value
		}
		resolved[section.Name] = values
	}
	return resolved, nil
}

// value: the values of a section in the shape that declared it.
func Read[Shape any](values Values) Shape {
	var shape Shape
	filled := reflect.ValueOf(&shape).Elem()
	for i := range filled.NumField() {
		value := values[filled.Type().Field(i).Tag.Get("json")]
		switch field := filled.Field(i); field.Kind() {
		case reflect.String:
			field.SetString(value)
		case reflect.Int:
			number, _ := strconv.Atoi(value)
			field.SetInt(int64(number))
		case reflect.Bool:
			yes, _ := strconv.ParseBool(value)
			field.SetBool(yes)
		}
	}
	return shape
}

// value: the values of a section as anything outside the program may see them: a secret says that it is set, never
// what it is.
func (s Section) Shown(values Values) Values {
	shown := Values{}
	for _, key := range s.Keys {
		switch {
		case !key.Secret:
			shown[key.Name] = values[key.Name]
		case values[key.Name] != "":
			shown[key.Name] = "(set)"
		}
	}
	return shown
}
