import AppKit

// invariant: the item's mark is S3b's front silhouette, the Dock icon of round 15 filled with its eye knocked out, its
// invariant: cloth hem's waves deepened to read at 16 px (the owner's pick of 2026-12-07), drawn from the SVGs of
// invariant: `icons/source/` point for point in an 18 pt frame, black on alpha, a template macOS tints
// invariant: for the bar it sits in. It has four forms and never a number: the ghost alone; with a dot at its bottom
// invariant: right corner when something needs you, whatever the count; with three dots knocked out in turn in place of
// invariant: its eye while an operation runs; dimmed and slashed when no engine answers. Each form is drawn at 18 pt,
// invariant: the bar's, lowered by `drop` on an 18 x 20 pt image, and 16 pt, the panel's, square, and the stories hold
// invariant: each to the renders of its SVG at 1x and 2x (plan amendments 161, 165 and 172).
public enum Glyph {
    public enum Form: String, CaseIterable {
        case plain = "spwn.ghost"
        case need = "spwn.ghost.need"
        case wave = "spwn.ghost.wave"
        case slashed = "spwn.ghost.slashed"
    }

    public static let side: CGFloat = 18
    public static let panel: CGFloat = 16

    // value: how far the bar's mark sits below its box's centre. The bar centres each item's image, and every item of
    // value: the owner's bar has its box on that one line; the ghost's dome and high eye pull its look up and its hem's
    // value: notches lighten its foot, so its visible middle reads about 0.85 pt above its box's (the owner, 2026-12-07:
    // value: "trop centré vers le haut"). The image grows twice the drop of room above the ghost: a whole pixel at 1x
    // value: and 2x, the shape and the need dot's place on it unchanged.
    public static let drop: CGFloat = 1

    // value: the wave's three dots lit in turn, each a hole knocked out of the body to that level: at phase 0 the left
    // value: dot is the faintest and the right one fully open, and each phase moves the open dot one place to the right.
    public static let levels: [CGFloat] = [0.4, 0.7, 1]
    public static let phases = 3
    static let waveDots: [CGFloat] = [6.05, 9, 11.95]
    static let waveRow: CGFloat = 7.772
    static let waveRadius: CGFloat = 1.48

    enum Edge {
        case line(NSPoint)
        case curve(NSPoint, NSPoint, NSPoint)
    }

    // value: the ghost on the 18 pt frame, from its left foot: up the flared left wall, the head's two cubics, down the
    // value: right wall, then the hem from right to left, each cubic `(to, control 1, control 2)`: the right foot's lobe,
    // value: two notches and two lobes growing toward the back, and the left foot curling up into the wall.
    static let foot = NSPoint(x: 1.044, y: 14.39)
    static let outline: [Edge] = [
        .line(NSPoint(x: 1.778, y: 7.687)),
        .curve(NSPoint(x: 9, y: 1.2), NSPoint(x: 1.778, y: 3.795), NSPoint(x: 4.667, y: 1.2)),
        .curve(NSPoint(x: 16.222, y: 7.687), NSPoint(x: 13.333, y: 1.2), NSPoint(x: 16.222, y: 3.795)),
        .line(NSPoint(x: 16.999, y: 14.39)),
        .curve(NSPoint(x: 16.173, y: 15.646), NSPoint(x: 17.095, y: 15.212), NSPoint(x: 16.752, y: 15.646)),
        .curve(NSPoint(x: 12.657, y: 13.561), NSPoint(x: 14.893, y: 15.646), NSPoint(x: 13.937, y: 13.561)),
        .curve(NSPoint(x: 9.141, y: 16.323), NSPoint(x: 11.377, y: 13.561), NSPoint(x: 10.421, y: 16.323)),
        .curve(NSPoint(x: 5.624, y: 13.41), NSPoint(x: 7.861, y: 16.323), NSPoint(x: 6.904, y: 13.41)),
        .curve(NSPoint(x: 2.108, y: 17), NSPoint(x: 4.345, y: 13.41), NSPoint(x: 3.388, y: 17)),
        .curve(NSPoint(x: 1.044, y: 14.39), NSPoint(x: 1.023, y: 17), NSPoint(x: 0.875, y: 15.931)),
    ]
    // value: how far a curve may stray from its true line when flattened, in points: the default 0.6 cuts a corner of
    // value: a 16 px mark by a quarter of a pixel.
    static let flatness: CGFloat = 0.01
    static let eye = NSPoint(x: 10.903, y: 6.822)
    static let eyeRadius: CGFloat = 2.508

    // value: the need's dot at the ghost's bottom right corner, and the room cut around it so it reads apart from the body.
    static let dot = NSPoint(x: 15.1, y: 14.9)
    static let dotRadius: CGFloat = 2.7
    static let room: CGFloat = 4

    // value: the slash from bottom left to top right, the gap cut along it, and how much of the ghost is left under it.
    static let slash = (from: NSPoint(x: 3, y: 15), to: NSPoint(x: 15, y: 3))
    static let slashWidth: CGFloat = 2
    static let gap: CGFloat = 4.6
    public static let dimmed: CGFloat = 0.45

    // value: a dimmed mark is the form drawn whole, then its ink cut to `dimmed`: the engine may be alive and silent.
    public static func image(
        _ form: Form, side: CGFloat = side, drop: CGFloat = 0, phase: Int = 0, dimmed: Bool = false, label: String
    ) -> NSImage {
        let image = NSImage(size: NSSize(width: side, height: side + 2 * drop), flipped: true) { _ in
            guard let context = NSGraphicsContext.current?.cgContext else { return false }
            context.saveGState()
            context.translateBy(x: 0, y: 2 * drop)
            context.scaleBy(x: side / Glyph.side, y: side / Glyph.side)
            context.setAlpha(dimmed ? Glyph.dimmed : 1)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            draw(form, phase: phase, in: context)
            context.endTransparencyLayer()
            context.restoreGState()
            return true
        }
        image.isTemplate = true
        image.accessibilityDescription = label
        return image
    }

    static func draw(_ form: Form, phase: Int, in context: CGContext) {
        NSColor.black.set()
        switch form {
        case .plain:
            ghost(eye: true)
        case .need:
            ghost(eye: true)
            context.setBlendMode(.clear)
            circle(dot, room).fill()
            context.setBlendMode(.normal)
            circle(dot, dotRadius).fill()
        case .wave:
            ghost(eye: false)
            context.setBlendMode(.destinationOut)
            for (at, x) in waveDots.enumerated() {
                let level = levels[(at + phases - phase % phases) % phases]
                NSColor.black.withAlphaComponent(level).setFill()
                circle(NSPoint(x: x, y: waveRow), waveRadius).fill()
            }
            context.setBlendMode(.normal)
        case .slashed:
            context.saveGState()
            context.setAlpha(dimmed)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            ghost(eye: true)
            context.endTransparencyLayer()
            context.restoreGState()
            context.setBlendMode(.clear)
            line(gap).stroke()
            context.setBlendMode(.normal)
            line(slashWidth).stroke()
        }
    }

    static func ghost(eye: Bool) {
        let body = NSBezierPath()
        body.move(to: foot)
        for edge in outline {
            switch edge {
            case let .line(to):
                body.line(to: to)
            case let .curve(to, first, second):
                body.curve(to: to, controlPoint1: first, controlPoint2: second)
            }
        }
        body.close()
        body.flatness = flatness
        NSColor.black.set()
        body.fill()
        if eye, let context = NSGraphicsContext.current?.cgContext {
            context.setBlendMode(.clear)
            circle(Glyph.eye, eyeRadius).fill()
            context.setBlendMode(.normal)
        }
    }

    static func circle(_ center: NSPoint, _ radius: CGFloat) -> NSBezierPath {
        let path = NSBezierPath(ovalIn: NSRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
        path.flatness = flatness
        return path
    }

    static func line(_ width: CGFloat) -> NSBezierPath {
        let path = NSBezierPath()
        path.move(to: slash.from)
        path.line(to: slash.to)
        path.lineWidth = width
        path.lineCapStyle = .round
        NSColor.black.set()
        return path
    }
}
