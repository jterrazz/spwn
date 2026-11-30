package application

import (
	"context"

	"spwn.sh/core/engine/engine/contract"
)

// value: the keys of the released program's preferences, each with where what it held is written now.
var retired = map[string]string{
	"name":         "nothing: spwn init names this Mac, and Spwn keeps the name",
	"vm_user":      "nothing: a machine's user is the one its image makes",
	"user_email":   "the git-identity setting of a Machinefile",
	"user_name":    "the git-identity setting of a Machinefile",
	"macs":         "nothing: pair the other Mac with spwn devices pair",
	"off_here":     "the extensions key of a Machinefile, or spwn extensions off",
	"never_sleeps": "nothing: keeping this Mac from sleeping is a page of its own now",
	"machinefile":  "nothing: follow a Machinefile with spwn machinefile follow",
}

const unknownKey = "nothing: no preference has this name, and spwn preferences show lists the ones Spwn reads"

// value: the preferences file of the owner, which the engine reads and never writes: where it is, said from `~/`,
// and the names its lines give, sorted, with whether it is there; a file that is not one line per name is refused
// by the read, `engine.bad-preferences`.
type Preferences struct {
	File  string
	Names func(ctx context.Context) (names []string, found bool, err error)
}

// invariant: the file is the owner's and is only read: a file that is not there is no preference given, and one
// that is not one line per name refuses the read whole. A line the program does not read stops nothing and is said
// with what to write instead, the released program's keys each with where what they held is written now.
func (p Preferences) Show(ctx context.Context, _ contract.NoInput) (contract.Preferences, error) {
	shown := contract.Preferences{File: p.File, Unread: []contract.Unread{}}
	if p.Names == nil {
		return shown, nil
	}
	names, found, err := p.Names(ctx)
	if err != nil {
		return contract.Preferences{}, err
	}
	shown.Found = found
	for _, name := range names {
		instead, was := retired[name]
		if !was {
			instead = unknownKey
		}
		shown.Unread = append(shown.Unread, contract.Unread{Key: name, Instead: instead})
	}
	return shown, nil
}
