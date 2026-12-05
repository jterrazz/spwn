import AppKit

// invariant: the item's mark is the ghost of the app's icon, drawn from `icons/source/spwn-glyph.svg` point for point:
// invariant: its body stroked at 6.6 and its eye filled at 8.6 on the ghost's 96 grid, leaning back 9°, in an 18 pt
// invariant: frame, black on alpha, a template macOS tints for the bar it sits in. The stories hold it, at 1x and 2x,
// invariant: to `icons/glyph.png` and `icons/glyph@2x.png`, the renders of that SVG (plan amendment 161).
public enum Glyph {
    public static let name = "spwn.ghost"
    public static let side: CGFloat = 18

    public static func image(label: String) -> NSImage {
        let image = NSImage(size: NSSize(width: side, height: side), flipped: true) { _ in
            draw()
            return true
        }
        image.isTemplate = true
        image.accessibilityDescription = label
        return image
    }

    static func draw() {
        let grid = NSAffineTransform()
        grid.translateX(by: 9, yBy: 9.2)
        grid.scale(by: 0.235)
        grid.translateX(by: -48, yBy: -50)
        grid.translateX(by: 48, yBy: 50)
        grid.rotate(byDegrees: -9)
        grid.translateX(by: -48, yBy: -50)

        let body = NSBezierPath()
        body.move(to: NSPoint(x: 24, y: 72))
        body.line(to: NSPoint(x: 24, y: 44))
        body.appendArc(withCenter: NSPoint(x: 48, y: 44), radius: 24, startAngle: 180, endAngle: 360, clockwise: false)
        body.line(to: NSPoint(x: 72, y: 72))
        for center in [64, 48, 32] as [CGFloat] {
            body.appendArc(withCenter: NSPoint(x: center, y: 72), radius: 8, startAngle: 0, endAngle: 180, clockwise: false)
        }
        body.close()
        body.transform(using: grid as AffineTransform)
        body.lineWidth = 6.6 * 0.235
        body.lineCapStyle = .round
        body.lineJoinStyle = .round

        let eye = NSBezierPath(ovalIn: NSRect(x: 55 - 8.6, y: 45 - 8.6, width: 17.2, height: 17.2))
        eye.transform(using: grid as AffineTransform)

        NSColor.black.set()
        body.stroke()
        eye.fill()
    }
}
