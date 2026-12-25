import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { addObstacle } from '../../config/walking'
import type { ThreeJSDrawing } from '../../threejsDrawing'
import { worldX, worldZ } from './calculatePosition'
import { shelvesPerCase } from './physicalLayout'
import type { Library } from './types'

// Shelf centres stay fixed. Leave the same clearance at the top and bottom
// of each slot, and use the lower clearance for the bottom plinth.
export const baseHeight = 0.16
const side = 0.14
const divider = 0.09
const dividerX = 2

export function shelfBays(library: Library) {
    const edge = library.bookcase.width / 2 - side
    const inner = dividerX - divider / 2
    const outer = dividerX + divider / 2
    return [
        [-edge, -outer],
        [-inner, inner],
        [outer, edge],
    ]
}

export function bookHeight(library: Library) {
    return library.bookcase.height / shelvesPerCase - 2 * baseHeight
}

export function woodenCase(library: Library) {
    const { width, height, depth } = library.bookcase
    const pitch = height / shelvesPerCase
    const boards: THREE.BoxGeometry[] = []
    const boardThickness = 0.1
    const span = width - 2 * side
    const fullDepth = 2 * depth

    // Sample strips from the room's hardwood image. Rotate the grain for
    // uprights and darken recessed panels towards the shelf above them.
    function board(
        w: number,
        h: number,
        d: number,
        x: number,
        y: number,
        tint: number,
        back = false,
    ) {
        const part = new THREE.BoxGeometry(w, h, d, 1, back ? 6 : 1, 1)
        const { uv, position } = part.attributes
        const colors = []
        const color = new THREE.Color(tint)
        const strip = (boards.length * 3) % 8
        for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i),
                v = uv.getY(i)
            const vertical = h > w
            const along = vertical ? v : u
            const across = vertical ? u : v
            if (back) {
                // Use a wider section of the grain for the broad inset panel.
                uv.setXY(i, 0.01 + u * 0.98, ((strip % 6) + 0.05 + 1.9 * v) / 8)
            } else {
                uv.setXY(
                    i,
                    0.015 + along * 0.44,
                    (strip + 0.08 + 0.82 * across) / 8,
                )
            }
            const t = position.getY(i) / h + 0.5
            const shade = back
                ? 1 - 0.67 * Math.pow(t, 4) - 0.34 * Math.pow(1 - t, 6)
                : 1
            colors.push(color.r * shade, color.g * shade, color.b * shade)
        }
        part.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
        part.translate(x, y, 0)
        boards.push(part)
    }

    const walnut = 0xbe8255
    const edge = 0xe4ae72
    // A recessed toe kick, six load-bearing decks and a stepped crown.
    board(
        span,
        baseHeight - boardThickness,
        fullDepth - 0.16,
        0,
        (baseHeight - boardThickness) / 2,
        0x633b27,
    )
    for (let i = 0; i < shelvesPerCase; i++) {
        const top = i * pitch + baseHeight
        board(
            span,
            boardThickness,
            fullDepth,
            0,
            top - boardThickness / 2,
            walnut,
        )
        board(span, 0.024, fullDepth + 0.025, 0, top - 0.024, edge)
        const opening =
            (i === shelvesPerCase - 1 ? height : (i + 1) * pitch + baseHeight) -
            boardThickness -
            top
        board(span, opening, 0.065, 0, top + opening / 2, 0x86543a, true)
        // Dividers lie between physical slots and leave the centre slot clear.
        for (const x of [-dividerX, dividerX])
            board(
                divider,
                opening,
                fullDepth - 0.025,
                x,
                top + opening / 2,
                walnut,
            )
    }
    for (const sign of [-1, 1]) {
        const x = (sign * (width - side)) / 2
        board(
            side,
            height - boardThickness,
            fullDepth,
            x,
            (height - boardThickness) / 2,
            walnut,
        )
        board(
            0.055,
            height - boardThickness,
            fullDepth + 0.035,
            x,
            (height - boardThickness) / 2,
            edge,
        )
    }
    board(
        width,
        boardThickness,
        fullDepth + 0.06,
        0,
        height - boardThickness / 2,
        walnut,
    )
    board(width, 0.032, fullDepth + 0.1, 0, height - 0.028, edge)
    const geometry = mergeGeometries(boards)
    for (const part of boards) part.dispose()
    return geometry
}

export function installBookcases(
    scene: THREE.Scene,
    drawing: ThreeJSDrawing,
    library: Library,
    startX: number,
    startZ: number,
) {
    const { width, height, depth } = library.bookcase
    const loader = new THREE.TextureLoader()
    const grain = loader.load('textures/hardwood2_diffuse.jpg')
    grain.colorSpace = THREE.SRGBColorSpace
    grain.anisotropy = 4
    const cases = new THREE.InstancedMesh(
        woodenCase(library),
        new THREE.MeshStandardMaterial({
            map: grain,
            vertexColors: true,
            roughness: 0.72,
        }),
        library.numberOfCases * library.numberOfRows,
    )
    cases.name = 'Wooden bookcases'
    cases.receiveShadow = true
    const legacy = new THREE.Group()
    legacy.name = 'Legacy bookcases'
    legacy.visible = false
    const box = new THREE.BoxGeometry(width, height, depth)
    const plain = new THREE.MeshBasicMaterial({ color: 0xcccccc })
    const fronts = Array.from(
        { length: 6 },
        () => new THREE.MeshBasicMaterial(),
    )
    const matrix = new THREE.Matrix4()
    let instance = 0
    for (let row = 0; row < library.numberOfRows; row++) {
        const z = worldZ(startZ, library, row)
        for (let col = 0; col < library.numberOfCases; col++) {
            const x = worldX(startX, library, col)
            cases.setMatrixAt(
                instance++,
                matrix.makeTranslation(x, 0, z - depth / 2),
            )
            // Register the original front and rear obstacle boxes once for
            // both renderers. Switching visibility never rebuilds physics.
            const front = fronts[col % fronts.length]
            for (const rear of [false, true]) {
                const mesh = new THREE.Mesh(box, [
                    plain,
                    plain,
                    plain,
                    plain,
                    front,
                    plain,
                ])
                mesh.name =
                    'book_case_' +
                    (row + 1) +
                    String.fromCharCode(97 + col) +
                    (rear ? '_back' : '')
                mesh.position.set(x, height / 2, rear ? z - depth : z)
                if (rear) mesh.rotation.y = Math.PI
                legacy.add(mesh)
                addObstacle(drawing, mesh, scene)
            }
        }
    }
    scene.add(cases, legacy)
    return (useLegacy: boolean) => {
        if (useLegacy && !fronts[0].map) {
            fronts.forEach((material, i) => {
                material.map = loader.load(
                    'textures/bookcase' + (i + 1) + '.png',
                )
                material.needsUpdate = true
            })
        }
        cases.visible = !useLegacy
        legacy.visible = useLegacy
    }
}
