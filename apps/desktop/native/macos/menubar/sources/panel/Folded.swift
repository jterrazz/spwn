import AppKit
import SwiftUI

// value: how the parts of the panel share its height, from the top: what it says of the engine, what needs you, the
// value: machines, and the buttons.
public enum Shares {
    // invariant: the first and the last part keep their height whatever the others hold, so Open and Quit are always
    // invariant: seen; what is left is for the needs and the machines, each in full when it fits, and neither under half
    // invariant: of it while it has more to show. A part given less than it asks scrolls.
    public static func heights(top: CGFloat, needs: CGFloat, machines: CGFloat, bottom: CGFloat, tallest: CGFloat) -> [CGFloat] {
        let room = max(0, tallest - top - bottom)
        guard needs + machines > room else { return [top, needs, machines, bottom] }
        let list = min(machines, max(room / 2, room - needs))
        return [top, room - list, list, bottom]
    }
}

// value: the four parts of the panel, one under the other, as `Shares` gives each its height.
struct Folded: Layout {
    func heights(_ parts: Subviews) -> [CGFloat] {
        let asked = parts.map { $0.sizeThatFits(ProposedViewSize(width: panelWidth, height: nil)).height.rounded(.up) }
        guard asked.count == 4 else { return asked }
        return Shares.heights(top: asked[0], needs: asked[1], machines: asked[2], bottom: asked[3], tallest: tallest)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        CGSize(width: panelWidth, height: heights(subviews).reduce(0, +))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for (part, height) in zip(subviews, heights(subviews)) {
            part.place(
                at: CGPoint(x: bounds.minX, y: y), anchor: .topLeading,
                proposal: ProposedViewSize(width: panelWidth, height: height)
            )
            y += height
        }
    }
}

extension Drawn {
    // value: the panel drawn off the screen, at one pixel per point, as its stories look at it.
    @MainActor
    public func pictured() -> NSBitmapImageRep? {
        let view = NSHostingView(rootView: PanelView(
            drawn: self, acting: nil, opened: 0,
            gestures: Gestures(act: { _, _ in }, fold: { _ in }, window: {}, quit: {})
        ))
        let size = view.fittingSize
        view.frame = NSRect(origin: .zero, size: size)
        let window = NSWindow(contentRect: view.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.appearance = NSAppearance(named: .aqua)
        window.contentView = view
        view.layoutSubtreeIfNeeded()
        guard let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: Int(size.width), pixelsHigh: Int(size.height), bitsPerSample: 8,
            samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
        ) else { return nil }
        rep.size = size
        view.cacheDisplay(in: view.bounds, to: rep)
        return rep
    }
}
