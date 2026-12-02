package domain

import (
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/machine/setting/contract"
)

// value: a setting as an entry of the store declares it. No listed value means any value.
type Declared struct {
	Name   string
	Values []string
}

var name = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

func Named(raw string) (string, error) {
	if !name.MatchString(raw) {
		return "", contract.UnknownSetting.Of(raw)
	}
	return raw, nil
}

// invariant: a setting that lists its values takes no other.
func Accept(declared Declared, value string) error {
	if len(declared.Values) > 0 && !slices.Contains(declared.Values, value) {
		return contract.BadValue.Of(declared.Name + "=" + value)
	}
	return nil
}

// invariant: a setting with steps says each, in the order they ran; one with none says only what became of its
// value.
func Effect(did []string, otherwise string) string {
	if len(did) == 0 {
		return otherwise
	}
	return strings.Join(did, ", then ")
}
