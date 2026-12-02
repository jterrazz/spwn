package application

import (
	"context"
	"errors"
	"maps"
	"slices"
	"strings"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/application/gateway"
	"spwn.sh/core/machine/image/internal/domain"
)

// value: the images this build knows, held on this Mac by the store it is handed, and the Machinefiles of the project
// an image is built from.
type Images struct {
	Known   []domain.Known
	Store   gateway.Store
	Recipes gateway.Recipes
}

// invariant: the images this Mac may hold are the ones this build fetches, then the ones built here, by their names;
// an image built here is known by its record alone.
func (i Images) all(ctx context.Context) ([]domain.Known, error) {
	built, err := i.Store.Built(ctx)
	if err != nil {
		return nil, said("the images built here", err)
	}
	all := slices.Clone(i.Known)
	for _, name := range slices.Sorted(maps.Keys(built)) {
		all = append(all, domain.Built(name, built[name]))
	}
	return all, nil
}

func (i Images) List(ctx context.Context, _ contract.NoInput) (contract.Images, error) {
	all, err := i.all(ctx)
	if err != nil {
		return contract.Images{}, err
	}
	listed := contract.Images{Images: []contract.Image{}}
	for _, image := range all {
		held, there, err := i.Store.Held(ctx, image.Name)
		if err != nil {
			return contract.Images{}, said(image.Name, err)
		}
		listed.Images = append(listed.Images, domain.Shown(image, held, there))
	}
	return listed, nil
}

func (i Images) Show(ctx context.Context, in contract.ImageInput) (contract.Image, error) {
	all, err := i.all(ctx)
	if err != nil {
		return contract.Image{}, err
	}
	image, err := domain.Find(all, in.Image)
	if err != nil {
		return contract.Image{}, err
	}
	held, there, err := i.Store.Held(ctx, image.Name)
	if err != nil {
		return contract.Image{}, said(image.Name, err)
	}
	return domain.Shown(image, held, there), nil
}

// invariant: the image named is known before anything is fetched; one held at the digest this build pins is current
// and fetched again by nobody, and with no name the images this Mac holds are the ones updated. An image built here is
// built again, never fetched.
func (i Images) Update(ctx context.Context, in contract.UpdateInput) (contract.Updated, error) {
	if in.Image != "" {
		if _, err := domain.Find(i.Known, in.Image); err != nil {
			return contract.Updated{}, err
		}
	}
	updated := contract.Updated{Fetched: []string{}, Current: []string{}}
	for _, image := range i.Known {
		held, there, err := i.Store.Held(ctx, image.Name)
		if err != nil {
			return updated, said(image.Name, err)
		}
		if in.Image != "" && in.Image != image.Name || in.Image == "" && !there {
			continue
		}
		if there && held.Source == image.Source {
			updated.Current = append(updated.Current, image.Name)
			continue
		}
		if err := i.Store.Fetch(ctx, image); err != nil {
			return updated, said(image.Name, err)
		}
		updated.Fetched = append(updated.Fetched, image.Name)
	}
	return updated, nil
}

// invariant: every Machinefile named is read, and its recipe made, before anything is built, so a file that makes no
// image refuses the whole call with nothing built. Bare, the images built here are read again from the Machinefile
// each was built from, and one is built again only when its guest is gone or that file changed. The memory is asked
// first, so a Mac whose images are still the released Spwn's reads no file.
func (i Images) Build(ctx context.Context, in contract.BuildInput) (contract.Built, error) {
	built := contract.Built{Built: []string{}, Current: []string{}}
	held, err := i.Store.Built(ctx)
	if err != nil {
		return built, said("the images built here", err)
	}
	var recipes []domain.Recipe
	for _, file := range strings.Fields(in.Machinefiles) {
		recipe, err := i.recipe(ctx, file)
		if err != nil {
			return built, err
		}
		if at := slices.IndexFunc(recipes, func(r domain.Recipe) bool { return r.Name == recipe.Name }); at >= 0 {
			if recipes[at].Machinefile != file {
				return built, contract.NoRecipe.Of(file + ": " + recipes[at].Machinefile + " names the image " + recipe.Name + " too")
			}
			continue
		}
		recipes = append(recipes, recipe)
	}
	if strings.TrimSpace(in.Machinefiles) == "" {
		for _, name := range slices.Sorted(maps.Keys(held)) {
			recipe, err := i.recipe(ctx, held[name].Machinefile)
			if err != nil {
				return built, err
			}
			_, there, err := i.Store.Held(ctx, name)
			if err != nil {
				return built, said(name, err)
			}
			if there && held[name].Recipe == recipe.Digest {
				built.Current = append(built.Current, name)
				continue
			}
			recipes = append(recipes, recipe)
		}
	}
	for _, recipe := range recipes {
		if err := i.Store.Build(ctx, recipe); err != nil {
			return built, said(recipe.Name, err)
		}
		built.Built = append(built.Built, recipe.Name)
	}
	return built, nil
}

func (i Images) recipe(ctx context.Context, file string) (domain.Recipe, error) {
	if i.Recipes == nil {
		return domain.Recipe{}, contract.NoRecipe.Of(file + ": no Machinefile is read here")
	}
	declared, err := i.Recipes(ctx, file)
	if err != nil {
		return domain.Recipe{}, contract.NoRecipe.Because(file, err)
	}
	return domain.RecipeOf(file, declared[domain.Key], domain.Digest(declared))
}

// invariant: an image this build fetches says by itself whether a machine made from it is locked down; one built here
// is locked down as one of its system fetched is, read from its record; any other declares none.
func (i Images) Locks(ctx context.Context, name string) (bool, error) {
	if known, err := domain.Find(i.Known, name); err == nil {
		return known.Lockdown, nil
	}
	held, recorded, err := i.Store.Recorded(ctx, name)
	if err != nil {
		return false, said(name, err)
	}
	if !recorded || held.Machinefile == "" {
		return false, nil
	}
	return domain.Locks(name, held)
}

// invariant: only an image this Mac holds is deleted; its guest goes first, then its record.
func (i Images) Delete(ctx context.Context, in contract.ImageInput) (contract.Deleted, error) {
	all, err := i.all(ctx)
	if err != nil {
		return contract.Deleted{}, err
	}
	image, err := domain.Find(all, in.Image)
	if err != nil {
		return contract.Deleted{}, err
	}
	if _, there, err := i.Store.Held(ctx, image.Name); err != nil || !there {
		if err != nil {
			return contract.Deleted{}, said(image.Name, err)
		}
		return contract.Deleted{}, contract.NoImage.Of(image.Name)
	}
	if err := i.Store.Delete(ctx, image.Name); err != nil {
		return contract.Deleted{}, said(image.Name, err)
	}
	return contract.Deleted{Name: image.Name}, nil
}

// value: the refusals of this brick, said as they are.
var own = []failure.Mode{contract.Running, contract.NoImage, contract.Released, contract.NoRecipe, contract.Unpinned, contract.BuildFailed}

// invariant: a refusal of this brick is said as it is; anything else is the host's failure, with its cause.
func said(name string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && slices.ContainsFunc(own, func(mode failure.Mode) bool { return known.Mode.Code == mode.Code }) {
		return known
	}
	return contract.HostFailed.Because(name, err)
}
