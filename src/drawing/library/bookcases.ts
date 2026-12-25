import {
    type CaseStyle,
    defaultStyle,
    woods,
    sheen,
    trims,
} from './bookcaseStyle'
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

export function woodenCase(library: Library, style: CaseStyle = defaultStyle) {
    const { width, height, depth } = library.bookcase
    const pitch = height / shelvesPerCase
    const boards: THREE.BoxGeometry[] = []
    const accents: THREE.BoxGeometry[] = []
    const [wood, edgeColor, backing, plinth] = woods[style.wood]
    const edge = 'trim'
    const ornate = style.profile === 'Ornate'
    const plain = style.profile === 'Plain'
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
        tint: number | typeof edge,
        back = false,
    ) {
        const part = new THREE.BoxGeometry(w, h, d, 1, back ? 6 : 1, 1)
        const { uv, position } = part.attributes
        const colors = []
        const color = new THREE.Color(tint === edge ? edgeColor : tint)
        const strip = ((boards.length + accents.length) * 3) % 8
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
        if (tint === edge) accents.push(part)
        else boards.push(part)
    }

    // A recessed toe kick, six load-bearing decks and a stepped crown.
    board(
        span,
        baseHeight - boardThickness,
        fullDepth - 0.16,
        0,
        (baseHeight - boardThickness) / 2,
        plinth,
    )
    if (ornate) board(span, 0.034, fullDepth + 0.04, 0, 0.035, edge)
    for (let i = 0; i < shelvesPerCase; i++) {
        const top = i * pitch + baseHeight
        board(
            span,
            boardThickness,
            fullDepth,
            0,
            top - boardThickness / 2,
            wood,
        )
        board(
            span,
            plain ? 0.04 : 0.024,
            fullDepth + (plain ? 0.012 : 0.025),
            0,
            top - (plain ? 0.05 : 0.024),
            edge,
        )
        if (ornate) board(span, 0.014, fullDepth + 0.04, 0, top - 0.078, edge)
        const opening =
            (i === shelvesPerCase - 1 ? height : (i + 1) * pitch + baseHeight) -
            boardThickness -
            top
        board(span, opening, 0.065, 0, top + opening / 2, backing, true)
        if (style.panels) {
            // Stepped fields behind the books, mirrored on both faces.
            for (const [left, right] of shelfBays(library)) {
                const middle = (left + right) / 2
                const width = right - left
                const y = top + opening / 2
                board(width - 0.16, opening - 0.16, 0.095, middle, y, plinth)
                board(width - 0.22, opening - 0.22, 0.13, middle, y, wood)
                board(
                    width - 0.34,
                    opening - 0.34,
                    0.16,
                    middle,
                    y,
                    backing,
                    true,
                )
            }
        }
        // Dividers lie between physical slots and leave the centre slot clear.
        for (const x of [-dividerX, dividerX])
            board(
                divider,
                opening,
                fullDepth - 0.025,
                x,
                top + opening / 2,
                wood,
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
            wood,
        )
        if (ornate) {
            for (const dx of [-0.044, 0, 0.044])
                board(
                    0.022,
                    height - 0.46,
                    fullDepth + 0.055,
                    x + dx,
                    height / 2,
                    dx === 0 ? edge : wood,
                )
            for (const y of [0.145, height - 0.195]) {
                board(0.19, 0.15, fullDepth + 0.08, x - sign * 0.025, y, wood)
                board(
                    0.19,
                    0.026,
                    fullDepth + 0.095,
                    x - sign * 0.025,
                    y - 0.045,
                    edge,
                )
                board(
                    0.19,
                    0.026,
                    fullDepth + 0.095,
                    x - sign * 0.025,
                    y + 0.045,
                    edge,
                )
            }
        } else if (!plain) {
            board(
                0.055,
                height - boardThickness,
                fullDepth + 0.035,
                x,
                (height - boardThickness) / 2,
                edge,
            )
        }
    }
    board(
        width,
        boardThickness,
        fullDepth + 0.06,
        0,
        height - boardThickness / 2,
        wood,
    )
    if (!plain) board(width, 0.032, fullDepth + 0.1, 0, height - 0.028, edge)
    if (ornate) {
        // Stay below the lowest overhead book flight.
        board(width, 0.12, fullDepth + 0.15, 0, height + 0.06, wood)
        board(width, 0.04, fullDepth + 0.21, 0, height + 0.14, edge)
        board(width, 0.07, fullDepth + 0.26, 0, height + 0.195, wood)
        for (let x = -width / 2 + 0.2; x < width / 2; x += 0.4)
            board(0.18, 0.078, fullDepth + 0.19, x, height + 0.055, edge)
    }
    // Two draw calls across all instances, regardless of the number of boards.
    const parts = [...boards, ...accents]
    const geometry = mergeGeometries(parts)
    const count = boards.reduce((n, part) => n + part.index!.count, 0)
    geometry.addGroup(0, count, 0)
    geometry.addGroup(count, geometry.index!.count - count, 1)
    for (const part of parts) part.dispose()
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
    const timber = new THREE.MeshStandardMaterial({
        map: grain,
        vertexColors: true,
        roughness: sheen.Satin,
    })
    const trim = new THREE.MeshStandardMaterial({
        map: grain,
        vertexColors: true,
        roughness: sheen.Satin,
    })
    let current = defaultStyle
    const cases = new THREE.InstancedMesh(
        woodenCase(library),
        [timber, trim],
        library.numberOfCases * library.numberOfRows,
    )
    function setStyle(style: CaseStyle) {
        if (
            style.wood !== current.wood ||
            style.profile !== current.profile ||
            style.panels !== current.panels
        ) {
            const previous = cases.geometry
            cases.geometry = woodenCase(library, style)
            cases.boundingBox = null
            cases.boundingSphere = null
            previous.dispose()
        }
        timber.roughness = sheen[style.sheen]
        const finish = trims[style.trim]
        const wood = style.trim === 'Wood'
        trim.color.setHex(finish.color)
        trim.metalness = finish.metalness
        trim.roughness = wood ? timber.roughness : finish.roughness
        if (trim.vertexColors !== wood) {
            trim.vertexColors = wood
            trim.map = wood ? grain : null
            trim.needsUpdate = true
        }
        current = style
    }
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
    function switchMode(useLegacy: boolean) {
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
    return Object.assign(switchMode, { setStyle })
}
