package domain

import "errors"

// invariant: commits are signed or they are not: the setting takes `on` or `off`, and says what follows.
func Signing(machine, value string) (string, error) {
	switch value {
	case "on":
		return "commits made on " + machine + " are signed with its account", nil
	case "off":
		return "commits made on " + machine + " are left unsigned", nil
	}
	return "", errors.New("it is `on` or `off`")
}
