import * as T from 'three'
import type { Piece } from 'chess.js'

// Models share geometry and materials across squares, captures and promotions.
export function pieceFactory() {
    const cache = new Map<string, T.Group>()
    const ivory = new T.MeshStandardMaterial({
        color: 0xfff2d2,
        roughness: 0.35,
    })
    const ebony = new T.MeshStandardMaterial({
        color: 0x263244,
        roughness: 0.31,
        metalness: 0.12,
    })
    const gold = new T.MeshStandardMaterial({
        color: 0xdba756,
        roughness: 0.32,
        metalness: 0.52,
    })
    return ({ color, type }: Piece) => {
        const key = color + type
        if (!cache.has(key)) {
            const g = new T.Group()
            const finish = color === 'w' ? ivory : ebony
            function add(shape: T.BufferGeometry, y = 0, material = finish) {
                const mesh = new T.Mesh(shape, material)
                mesh.position.y = y
                g.add(mesh)
                return mesh
            }
            const lathe = (profile: number[][]) =>
                add(
                    new T.LatheGeometry(
                        profile.map(([x, y]) => new T.Vector2(x, y)),
                        36,
                    ),
                )
            const ball = (r: number, y: number) =>
                add(new T.SphereGeometry(r, 24, 16), y)
            const ring = (r: number, y: number) => {
                add(new T.TorusGeometry(r, 0.019, 8, 36), y, gold).rotation.x =
                    Math.PI / 2
            }
            const h = { p: 0.45, r: 0.58, n: 0.28, b: 0.72, q: 0.82, k: 0.86 }[
                type
            ]
            lathe([
                [0, 0],
                [0.312, 0],
                [0.35, 0.04],
                [0.35, 0.1],
                [0.32, 0.15],
                [0.27, 0.17],
                [0.29, 0.2],
                [0.29, 0.225],
                [0.24, 0.25],
                [0.21, 0.27],
                [0.16, h * 0.68 + 0.09],
                [0.14, h],
                [0.23, h + 0.045],
                [0.23, h + 0.09],
                [0.16, h + 0.12],
                [0, h + 0.12],
            ])
            ring(0.326, 0.135)
            if (type === 'p') {
                ball(0.215, h + 0.255)
                g.scale.setScalar(0.84)
            } else if (type === 'r') {
                add(new T.CylinderGeometry(0.306, 0.26, 0.17, 32), h + 0.11)
                for (let i = 0; i < 6; i++) {
                    const angle = (i * Math.PI) / 3
                    const tooth = add(
                        new T.BoxGeometry(0.16, 0.125, 0.105),
                        h + 0.244,
                    )
                    tooth.position.x = 0.245 * Math.sin(angle)
                    tooth.position.z = 0.245 * Math.cos(angle)
                    tooth.rotation.y = angle
                }
            } else if (type === 'n') {
                const outline = new T.Shape()
                outline.moveTo(-0.28, 0)
                outline.bezierCurveTo(-0.34, 0.38, -0.19, 0.64, 0.04, 0.74)
                outline.lineTo(0.13, 0.82)
                outline.lineTo(0.15, 0.69)
                outline.lineTo(0.39, 0.41)
                outline.lineTo(0.34, 0.3)
                outline.lineTo(0.16, 0.34)
                outline.lineTo(0.08, 0.42)
                outline.bezierCurveTo(-0.03, 0.24, 0.16, 0.18, 0.23, 0)
                outline.closePath()
                const horse = add(
                    new T.ExtrudeGeometry(outline, {
                        depth: 0.17,
                        bevelSize: 0.037,
                        bevelThickness: 0.04,
                        bevelSegments: 3,
                    }),
                    0.36,
                )
                horse.position.z = -0.085
                for (const z of [-0.13, 0.13])
                    add(
                        new T.SphereGeometry(0.027, 10, 8),
                        0.92,
                        gold,
                    ).position.set(0.14, 0.92, z)
                g.rotation.y = color === 'w' ? 0.65 : Math.PI + 0.65
            } else if (type === 'b') {
                lathe([
                    [0, h + 0.1],
                    [0.14, h + 0.1],
                    [0.21, h + 0.19],
                    [0.19, h + 0.29],
                    [0.13, h + 0.4],
                    [0, h + 0.53],
                ])
                ball(0.061, h + 0.53)
                const cut = add(
                    new T.TorusGeometry(0.167, 0.018, 8, 32),
                    h + 0.315,
                    gold,
                )
                cut.rotation.set(Math.PI / 2, 0, 0.58, 'ZXY')
            } else if (type === 'q') {
                lathe([
                    [0, h + 0.08],
                    [0.15, h + 0.08],
                    [0.195, h + 0.245],
                    [0.27, h + 0.34],
                    [0, h + 0.34],
                ])
                for (let i = 0; i < 8; i++) {
                    const point = add(
                        new T.SphereGeometry(0.057, 12, 8),
                        h + 0.367,
                        gold,
                    )
                    point.position.x = 0.24 * Math.cos((i * Math.PI) / 4)
                    point.position.z = 0.24 * Math.sin((i * Math.PI) / 4)
                }
                ball(0.115, h + 0.405)
            } else {
                ball(0.213, h + 0.225)
                ring(0.207, h + 0.23)
                add(new T.BoxGeometry(0.084, 0.39, 0.084), h + 0.53, gold)
                add(new T.BoxGeometry(0.28, 0.084, 0.084), h + 0.588, gold)
            }
            cache.set(key, g)
        }
        return cache.get(key)!.clone()
    }
}
