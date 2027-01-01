// Each snippet can be saved as its own .vey extension. The public
// points field is declared by the editor and supplied at preview time.
export const positionExamples = [
  [
    'Move the selected object',
    `pub fn arrange(count: int, selected: int, amount: double) {
    points[selected].x += amount
}`,
  ],
  [
    'Repeat spacing across a group',
    `// Use the selected point as the anchor.
pub fn arrange(count: int, selected: int, amount: double) {
    let group = points[selected].group
    let parent = points[selected].parent
    let x = points[selected].x
    var before = 0
    for i in 0..selected {
        if points[i].group == group && points[i].parent == parent {
            before += 1
        }
    }
    var k = -before
    for i in 0..count {
        if points[i].group == group && points[i].parent == parent {
            points[i].x = x + double(k) * amount
            k += 1
        }
    }
}`,
  ],
  [
    'Snap to a square grid',
    `// Amount is the distance between grid lines.
pub fn arrange(count: int, selected: int, amount: double) {
    if amount <= 0.0f64 { return }
    for i in 0..count {
        points[i].x = round(points[i].x / amount) * amount
        points[i].y = round(points[i].y / amount) * amount
    }
}`,
  ],
  [
    'Fan out from the selection',
    `// Scale the spacing of siblings around the anchor.
pub fn arrange(count: int, selected: int, amount: double) {
    let x = points[selected].x
    let y = points[selected].y
    for i in 0..count {
        if points[i].parent == points[selected].parent {
            points[i].x = x + (points[i].x - x) * amount
            points[i].y = y + (points[i].y - y) * amount
        }
    }
}`,
  ],
]
