package domain

// invariant: a name of a Mac is lowercase letters, digits and dashes, a letter first and no dash last, at most 63
// of them: a word every device, every shell and every address takes as it is.
func Sound(name string) bool {
	if name == "" || len(name) > 63 || name[0] < 'a' || name[0] > 'z' || name[len(name)-1] == '-' {
		return false
	}
	for _, r := range name {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '-' {
			return false
		}
	}
	return true
}
