package application

import (
	"context"
	"errors"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/application/gateway"
	"spwn.sh/core/machine/image/internal/domain"
)

// value: the images this build knows, held on this Mac by the store it is handed.
type Images struct {
	Known []domain.Known
	Store gateway.Store
}

func (i Images) List(ctx context.Context, _ contract.NoInput) (contract.Images, error) {
	listed := contract.Images{Images: []contract.Image{}}
	for _, image := range i.Known {
		held, there, err := i.Store.Held(ctx, image.Name)
		if err != nil {
			return contract.Images{}, said(image.Name, err)
		}
		listed.Images = append(listed.Images, domain.Shown(image, held, there))
	}
	return listed, nil
}

func (i Images) Show(ctx context.Context, in contract.ImageInput) (contract.Image, error) {
	image, err := domain.Find(i.Known, in.Image)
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
// and fetched again by nobody, and with no name the images this Mac holds are the ones updated.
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

// invariant: only an image this Mac holds is deleted; its guest goes first, then its record.
func (i Images) Delete(ctx context.Context, in contract.ImageInput) (contract.Deleted, error) {
	image, err := domain.Find(i.Known, in.Image)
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

// invariant: a refusal of this brick is said as it is; anything else is the host's failure, with its cause.
func said(name string, err error) error {
	var known *failure.Error
	if errors.As(err, &known) && (known.Mode.Code == contract.Running.Code || known.Mode.Code == contract.NoImage.Code || known.Mode.Code == contract.Released.Code) {
		return known
	}
	return contract.HostFailed.Because(name, err)
}
