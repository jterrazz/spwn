package host

import (
	"context"
	"errors"
	"fmt"
	"path"
	"regexp"
	"slices"
	"strings"
	"sync"

	"spwn.sh/core/engine/system"
	systemfiles "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
)

// value: a program an admin step runs, by its bare name: never a path, never an option.
var bare = regexp.MustCompile(`^[a-z][a-z0-9._-]*$`)

// value: what is wrong with the plans an extension declares it needs root for: a plan that is no noun, named twice,
// or that does nothing; a step that is not sound, does not claim root, or runs a program that is no bare name or that
// reaches root by itself; plans without the grant, or the grant with none.
func admin(e extension.Extension) string {
	granted := slices.Contains(e.Grants, extension.RunAsRoot)
	switch {
	case granted && len(e.Admin) == 0:
		return fmt.Sprintf("the grant %s declares no plan of `Admin`: it would reach root for nothing", extension.RunAsRoot)
	case !granted && len(e.Admin) > 0:
		return fmt.Sprintf("the plans of `Admin` need the grant %s: they run as root", extension.RunAsRoot)
	}
	for i, plan := range e.Admin {
		if !noun.MatchString(plan.Name) || slices.ContainsFunc(e.Admin[:i], func(o extension.AdminPlan) bool { return o.Name == plan.Name }) {
			return fmt.Sprintf("the admin plan %q is no noun, or is named twice", plan.Name)
		}
		if len(plan.Does) == 0 {
			return fmt.Sprintf("the admin plan %s does nothing", plan.Name)
		}
		for _, step := range slices.Concat(plan.Does, plan.Undo) {
			run := step.Run()
			switch {
			case step.Sound() != nil:
				return fmt.Sprintf("the admin plan %s: a step %s", plan.Name, step.Sound())
			case !step.Root():
				return fmt.Sprintf("the admin plan %s: the step %s does not claim root", plan.Name, step.Does())
			case !bare.MatchString(run[0]):
				return fmt.Sprintf("the admin plan %s: the program %q is no bare name", plan.Name, run[0])
			case system.Escalates(run[0]):
				return fmt.Sprintf("the admin plan %s: the program %s reaches root by itself: an admin step names the program root runs", plan.Name, run[0])
			}
		}
	}
	return ""
}

// invariant: the engine checks and runs its own copy of the plans each extension declares in `Admin`, taken once as
// the program is composed, before any check: what the extension still holds of them, changed after, never reaches
// the port of root.
func Hold(extensions ...extension.Extension) []extension.Extension {
	held := make([]extension.Extension, len(extensions))
	for i, e := range extensions {
		if e.Admin != nil {
			plans := make([]extension.AdminPlan, len(e.Admin))
			for j, plan := range e.Admin {
				plans[j] = owned(plan)
			}
			e.Admin = plans
		}
		held[i] = e
	}
	return held
}

func owned(plan extension.AdminPlan) extension.AdminPlan {
	return extension.AdminPlan{Name: plan.Name, Does: slices.Clone(plan.Does), Undo: slices.Clone(plan.Undo)}
}

// value: the plan of that name the extension declares in `Admin`, as a copy of its own.
func Plan(e extension.Extension, name string) (extension.AdminPlan, bool) {
	at := slices.IndexFunc(e.Admin, func(plan extension.AdminPlan) bool { return plan.Name == name })
	if at < 0 {
		return extension.AdminPlan{}, false
	}
	return owned(e.Admin[at]), true
}

// value: what is wrong with the folders of the home an extension says it reads and removes files of: one that is no
// clean path below the home, or named twice; folders without the grant, or the grant with none.
func homeFolders(e extension.Extension) string {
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

// invariant: the engine alone runs a declared plan: its steps and the steps that take them back reach the port as its
// own admin steps, each with its words and its exact command, asked once; the extension is handed what runs them, and
// never a step to run.
func Root(ctx context.Context, port systemfiles.RootPort, plan extension.AdminPlan) (extension.Rooted, error) {
	steps := slices.Concat(plan.Does, plan.Undo)
	admins := make([]systemfiles.Admin, len(steps))
	for i, step := range steps {
		admins[i] = systemfiles.Admin{Does: step.Does(), Command: command(step)}
	}
	authorized, err := port.Authorize(ctx, admins)
	if err != nil {
		return nil, err
	}
	return &rooted{authorized: authorized, plan: plan}, nil
}

func command(step extension.Step) systemfiles.Command {
	run := step.Run()
	if len(run) == 0 {
		return systemfiles.Command{}
	}
	return systemfiles.Command{Program: run[0], Args: run[1:]}
}

type rooted struct {
	authorized systemfiles.Authorized
	plan       extension.AdminPlan

	mu    sync.Mutex
	ran   bool
	ended bool
}

func (r *rooted) Run(ctx context.Context) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.ended || r.ran {
		return fmt.Errorf("the admin plan %s ran or ended already", r.plan.Name)
	}
	r.ran = true
	return run(ctx, r.authorized, r.plan.Does)
}

func (r *rooted) End(ctx context.Context) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.ended {
		return nil
	}
	r.ended = true
	var undone error
	if r.ran {
		undone = run(ctx, r.authorized, r.plan.Undo)
	}
	return errors.Join(undone, r.authorized.End(ctx))
}

// invariant: the steps run in order, and the first that could not run, or answered a status other than 0, stops them.
func run(ctx context.Context, authorized systemfiles.Authorized, steps []extension.Step) error {
	for _, step := range steps {
		ran, err := authorized.Run(ctx, command(step))
		switch {
		case err != nil:
			return err
		case ran.Exit != 0:
			return fmt.Errorf("`%s` answered exit %d", strings.Join(step.Run(), " "), ran.Exit)
		}
	}
	return nil
}
