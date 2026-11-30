package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"strconv"
)

var ruleP02 = Rule{ID: "P-02", Name: "the API has one number in both languages", Protects: "what an extension imports in Go and in TypeScript is one API: the entry of `@spwn/extension` says the number `core/extension` is committed under, and its surface is read from that one file", Check: Tree.twinned}

var scriptNumber = regexp.MustCompile(`(?m)^export const api = (\d+);$`)

var scriptStranger = regexp.MustCompile(`(?m)^export (?:type )?(?:\*|\{[^}]*\}) from '(?:[^.]|\.[^/])`)

// invariant: the API has one number in both languages: the entry of `@spwn/extension` says the number the surface of
// `core/extension` is committed under, and its surface is read from the files beside that entry.
func (t Tree) twinned() []string {
	committed, _ := fs.ReadFile(t.FS, api+"/api.txt")
	number := 0
	if _, err := fmt.Sscanf(string(committed), "api: %d\n", &number); err != nil {
		return nil
	}
	raw, err := fs.ReadFile(t.FS, scriptEntry)
	if err != nil {
		return []string{fmt.Sprintf("%s: is not there: the API is given in both languages", scriptEntry)}
	}
	said := scriptNumber.FindStringSubmatch(string(raw))
	switch {
	case said == nil:
		return []string{fmt.Sprintf("%s: does not say `export const api = %d;`: the API has one number in both languages", scriptEntry, number)}
	case said[1] != strconv.Itoa(number):
		return []string{fmt.Sprintf("%s: says the API is %s, and %s/api.txt says %d: the API has one number in both languages", scriptEntry, said[1], api, number)}
	case scriptStranger.MatchString(scriptSource(t.FS)):
		return []string{fmt.Sprintf("%s: exports from another folder: the surface is read from the files beside the entry, name by name", scriptEntry)}
	}
	return nil
}
