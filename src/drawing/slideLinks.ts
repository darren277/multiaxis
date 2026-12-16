import * as THREE from 'three'

// Route longer edges through empty columns or the gutters between columns.
export function slideLinks(
    rows: THREE.Object3D[][],
    pitch: { x: number; y: number },
) {
    const result = new THREE.Group()
    const points = new Map<string, { x: number; y: number; box: THREE.Box3 }>()
    rows.forEach((row, y) =>
        row.forEach((object) => {
            points.set(object.name, {
                x: object.userData.slot,
                y,
                box: new THREE.Box3().setFromObject(object),
            })
        }),
    )
    const line = new THREE.MeshBasicMaterial({ color: 0x5b829f })
    const head = new THREE.MeshBasicMaterial({ color: 0xf7af59 })
    const up = new THREE.Vector3(0, 1, 0)
    const stem = new THREE.CylinderGeometry(0.046, 0.046, 1, 6)
    const tip = new THREE.ConeGeometry(0.19, 0.38, 10)
    function segment(a: THREE.Vector3, b: THREE.Vector3, last: boolean) {
        const vector = b.clone().sub(a)
        const length = vector.length()
        if (length < 0.001) return
        const direction = vector.normalize()
        const body = new THREE.Mesh(stem, line)
        body.quaternion.setFromUnitVectors(up, direction)
        body.scale.y = Math.max(0.001, length - (last ? 0.32 : 0))
        body.position.copy(a).addScaledVector(direction, body.scale.y / 2)
        result.add(body)
        if (last) {
            const arrow = new THREE.Mesh(tip, head)
            arrow.quaternion.copy(body.quaternion)
            arrow.position.copy(b).addScaledVector(direction, -0.19)
            result.add(arrow)
        }
    }
    const pos = (x: number, y: number) =>
        new THREE.Vector3(x * pitch.x, -y * pitch.y, -0.16)
    for (const object of rows.flat()) {
        const a = points.get(object.name)!
        const links: string[] = object.userData.links ?? []
        links.forEach((name, i) => {
            const b = points.get(name)!
            const dx = b.x - a.x,
                dy = b.y - a.y
            const steps: THREE.Vector3[] = []
            if (!dy) {
                steps.push(
                    pos(a.box.max.x / pitch.x + 0.14, a.y),
                    pos(b.box.min.x / pitch.x - 0.14, b.y),
                )
            } else {
                const offset = (i - (links.length - 1) / 2) * 0.32
                steps.push(
                    new THREE.Vector3(
                        a.x * pitch.x + offset,
                        a.box.min.y - 0.12,
                        -0.16,
                    ),
                )
                const end = new THREE.Vector3(
                    b.x * pitch.x - Math.sign(dx) * 0.34,
                    b.box.max.y + 0.15,
                    -0.16,
                )
                if (
                    dx ||
                    Array.from(points.values()).some(
                        (p) => p.x === a.x && p.y > a.y && p.y < b.y,
                    )
                ) {
                    const startY = a.y + 0.5 + offset * 0.22
                    const endY = b.y - 0.5
                    const lane =
                        object.userData.lanes?.[name] ??
                        b.x - (Math.sign(dx) || 1) * 0.5
                    if (dy > 1) {
                        if (Math.abs(lane - a.x) > 0.6)
                            steps.push(
                                pos(a.x + Math.sign(lane - a.x) * 0.4, startY),
                            )
                        steps.push(pos(lane, startY), pos(lane, endY))
                        if (Math.abs(lane - b.x) > 0.6)
                            steps.push(
                                pos(b.x + Math.sign(lane - b.x) * 0.4, endY),
                            )
                    } else if (Math.abs(dx) > 1) {
                        steps.push(
                            pos(a.x + Math.sign(dx) * 0.45, startY),
                            pos(b.x - Math.sign(dx) * 0.45, startY),
                        )
                    }
                }
                steps.push(end)
            }
            for (let j = 1; j < steps.length; j++)
                segment(steps[j - 1], steps[j], j === steps.length - 1)
        })
    }
    return result
}
