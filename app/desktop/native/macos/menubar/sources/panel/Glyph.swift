import AppKit

// invariant: the item's mark is G2 of GLYPH-R4, the Dock ghost upright and symmetric with a soft cloth hem, filled with
// invariant: its eye knocked out on its axis, as tall as the bar's system items (the owner, 2026-12-10: "G2 mais plus
// invariant: haut je pense, pour match la taille des autres icons macos"), drawn from the SVGs of
// invariant: `icons/source/` point for point in an 18 pt frame, black on alpha, a template macOS tints
// invariant: for the bar it sits in. It has four forms and never a number: the ghost alone; with a dot at its bottom
// invariant: right corner when something needs you, whatever the count; with three dots knocked out in turn in place of
// invariant: its eye while an operation runs; dimmed and slashed when no engine answers. Each form is drawn at 18 pt,
// invariant: the bar's, and 16 pt, the panel's, and the stories hold each to the renders of its SVG at 1x and 2x (plan
// invariant: amendments 161, 165 and 172).
public enum Glyph {
    public enum Form: String, CaseIterable {
        case plain = "spwn.ghost"
        case need = "spwn.ghost.need"
        case wave = "spwn.ghost.wave"
        case slashed = "spwn.ghost.slashed"
    }

    public static let side: CGFloat = 18
    public static let panel: CGFloat = 16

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

    // value: the ghost on the 18 pt frame, 16 pt tall from 1 to 17 like the bar's system items and centred on its line,
    // value: mirrored about x = 9, from its left foot: up the flared left wall, the head's two cubics, down the right
    // value: wall, then the hem from right to left, each cubic `(to, control 1, control 2)`: the right foot's lobe, a
    // value: notch, the centre lobe a little shorter, a notch, the left foot's lobe, and the left foot curling up into
    // value: the wall. The eye is on the axis.
    static let foot = NSPoint(x: 0.542, y: 15.2)
    static let outline: [Edge] = [
        .line(NSPoint(x: 1.138, y: 7.624)),
        .curve(NSPoint(x: 9, y: 1), NSPoint(x: 1.138, y: 3.517), NSPoint(x: 4.126, y: 1)),
        .curve(NSPoint(x: 16.862, y: 7.624), NSPoint(x: 13.874, y: 1), NSPoint(x: 16.862, y: 3.517)),
        .line(NSPoint(x: 17.458, y: 15.2)),
        .curve(NSPoint(x: 16.2, y: 17), NSPoint(x: 17.529, y: 16.1), NSPoint(x: 16.95, y: 17)),
        .curve(NSPoint(x: 13.3, y: 14.752), NSPoint(x: 15.144, y: 17), NSPoint(x: 14.356, y: 14.752)),
        .curve(NSPoint(x: 9, y: 16.8), NSPoint(x: 11.735, y: 14.752), NSPoint(x: 10.565, y: 16.8)),
        .curve(NSPoint(x: 4.7, y: 14.752), NSPoint(x: 7.435, y: 16.8), NSPoint(x: 6.265, y: 14.752)),
        .curve(NSPoint(x: 1.8, y: 17), NSPoint(x: 3.644, y: 14.752), NSPoint(x: 2.856, y: 17)),
        .curve(NSPoint(x: 0.542, y: 15.2), NSPoint(x: 1.05, y: 17), NSPoint(x: 0.471, y: 16.1)),
    ]
    // value: how far a curve may stray from its true line when flattened, in points: the default 0.6 cuts a corner of
    // value: a 16 px mark by a quarter of a pixel.
    static let flatness: CGFloat = 0.01
    static let eye = NSPoint(x: 9, y: 6.538)
    static let eyeRadius: CGFloat = 2.606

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
        _ form: Form, side: CGFloat = side, phase: Int = 0, dimmed: Bool = false, label: String
    ) -> NSImage {
        let image = NSImage(size: NSSize(width: side, height: side), flipped: true) { _ in
            guard let context = NSGraphicsContext.current?.cgContext else { return false }
            context.saveGState()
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
