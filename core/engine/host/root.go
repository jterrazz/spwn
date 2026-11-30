package host

import (
	"context"
	"fmt"
	"path"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/engine/system"
	systemfiles "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
)

// value: a program an admin step runs, by its bare name: never a path, never an option.
var bare = regexp.MustCompile(`^[a-z][a-z0-9._-]*$`)

// value: what is wrong with what an extension says it runs as root: a program that is no bare name, named twice, or
// one that reaches root by itself; programs without the grant, or the grant with none.
func admin(e extension.Extension) string {
	granted := slices.Contains(e.Grants, extension.RunAsRoot)
	switch {
	case granted && len(e.Admin) == 0:
		return fmt.Sprintf("the grant %s names no program of `Admin`: it would reach root for nothing", extension.RunAsRoot)
	case !granted && len(e.Admin) > 0:
		return fmt.Sprintf("the programs of `Admin` need the grant %s: they run as root", extension.RunAsRoot)
	}
	for i, program := range e.Admin {
		switch {
		case !bare.MatchString(program) || slices.Contains(e.Admin[:i], program):
			return fmt.Sprintf("the admin program %q is no bare name, or is named twice", program)
		case system.Escalates(program):
			return fmt.Sprintf("the admin program %s reaches root by itself: an admin step names the program root runs", program)
		}
	}
	return ""
}

// value: what is wrong with the folders of the home an extension says it reads and removes files of: one that is no
// clean path below the home, or named twice; folders without the grant, or the grant with none.
func home(e extension.Extension) string {
	granted := slices.Contains(e.Grants, extension.HomeFiles)
	switch {
	case granted && len(e.Home) == 0:
		return fmt.Sprintf("the grant %s names no folder of `Home`: it would reach the home for nothing", extension.HomeFiles)
	case !granted && len(e.Home) > 0:
		return fmt.Sprintf("the folders of `Home` need the grant %s: their files are removed", extension.HomeFiles)
	}
	for i, folder := range e.Home {
		if folder == "" || path.IsAbs(folder) || path.Clean(folder) != folder || folder == "." || folder == ".." || strings.HasPrefix(folder, "../") || slices.Contains(e.Home[:i], folder) {
			return fmt.Sprintf("the folder of the home %q is no clean path below it, or is named twice", folder)
		}
	}
	return ""
}

// invariant: the admin steps reach the port as its own admin steps, each with its words and its exact command; the
// authorization it gives runs a step as that command, and nothing else.
func Root(ctx context.Context, port systemfiles.RootPort, steps []extension.Step) (extension.Rooted, error) {
	admins := make([]systemfiles.Admin, len(steps))
	for i, step := range steps {
		admins[i] = systemfiles.Admin{Does: step.Does, Command: command(step)}
	}
	authorized, err := port.Authorize(ctx, admins)
	if err != nil {
		return nil, err
	}
	return rooted{authorized: authorized}, nil
}

func command(step extension.Step) systemfiles.Command {
	if len(step.Run) == 0 {
		return systemfiles.Command{}
	}
	return systemfiles.Command{Program: step.Run[0], Args: step.Run[1:]}
}

type rooted struct {
	authorized systemfiles.Authorized
}

func (r rooted) Run(ctx context.Context, step extension.Step) (extension.Ran, error) {
	ran, err := r.authorized.Run(ctx, command(step))
	if err != nil {
		return extension.Ran{}, err
	}
	return extension.Ran{Output: ran.Output + ran.Errors, Exit: ran.Exit}, nil
}

func (r rooted) End(ctx context.Context) error {
	return r.authorized.End(ctx)
}
