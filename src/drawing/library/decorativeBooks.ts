import * as THREE from 'three'
import type { Library } from './types'
import { shelvesPerCase } from './physicalLayout'
import { baseHeight, bookHeight, shelfBays } from './bookcases'
import { rowPitchZ, worldX, worldZ } from './calculatePosition'

const bindings = [
    0x67302a, 0x873e31, 0x512e38, 0x974d32, 0x9c6c46, 0xc19157, 0xb29e77,
    0x214c48, 0x374e39, 0x586951, 0x334e65, 0x21374e, 0x473b51, 0x49352b,
]

// Three shared jacket designs. The top strip is reserved for the page edges.
function binding(style: number) {
    const w = 64,
        h = 256
    const ink = new Uint8Array(w * h * 4)
    const foil = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4
            const edge = Math.min(x, w - 1 - x)
            const page = y >= 241 && edge > 4 && y < 254
            const shade = page
                ? 0
                : Math.min(1, 0.55 + edge * 0.09) *
                  (0.9 + 0.055 * Math.cos(x * 2) + 0.04 * Math.sin(y * 3 + x)) *
                  (y < 9 ? 0.68 : 1)
            const band =
                style === 0
                    ? [20, 28, 169, 212].includes(y)
                    : style === 1
                      ? [27, 30, 151, 154, 213, 216].includes(y)
                      : [18, 219].includes(y)
            const stamp =
                style === 0
                    ? Math.abs(x - 32) + Math.abs(y - 191) < 7
                    : style === 1
                      ? edge > 10 && [173, 179, 186, 192].includes(y)
                      : edge > 8 &&
                        y >= 164 &&
                        y <= 207 &&
                        (edge < 11 ||
                            y < 166 ||
                            y > 205 ||
                            (edge > 17 && [178, 184, 190, 196].includes(y)))
            const gold = page
                ? 0.75 + 0.08 * Math.cos(y * 3)
                : band || stamp
                  ? 0.56
                  : 0
            ink.set([shade * 255, shade * 255, shade * 255, 255], i)
            foil.set([gold * 255, gold * 196, gold * 114, 255], i)
        }
    const texture = (data: Uint8Array) => {
        const map = new THREE.DataTexture(data, w, h)
        map.generateMipmaps = true
        map.minFilter = THREE.LinearMipmapLinearFilter
        map.magFilter = THREE.LinearFilter
        map.needsUpdate = true
        return map
    }
    return new THREE.MeshStandardMaterial({
        map: texture(ink),
        emissive: 0xffffff,
        emissiveMap: texture(foil),
        roughness: 0.83,
    })
}

type Slot = {
    x: number
    y: number
    z: number
    width: number
    height: number
    depth: number
    color: number
    rank: number
    shelf: number
}

// Choose capacity and proportions once. Increasing the slider extends existing
// runs of books from one end of each bay instead of shuffling the shelves.
function generate(library: Library, startX: number, startZ: number) {
    let seed = 85427
    function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
    }
    const { height, depth } = library.bookcase
    const bays = shelfBays(library)
    const batches: Slot[][] = []
    for (let row = 0; row < library.numberOfRows; row++) {
        const styles: Slot[][] = [[], [], []]
        const z = worldZ(startZ, library, row) - depth / 2
        for (let col = 0; col < library.numberOfCases; col++) {
            const center = worldX(startX, library, col)
            for (let level = 0; level < shelvesPerCase; level++) {
                const bottom = (level * height) / shelvesPerCase + baseHeight
                for (const [left, right] of bays) {
                    const span = right - left
                    const count = Math.round(span / (0.29 + random() * 0.11))
                    const weights = Array.from(
                        { length: count },
                        () => 0.62 + random() * 0.76,
                    )
                    const scale = span / weights.reduce((a, b) => a + b, 0)
                    const backwards = random() < 0.5
                    let cursor = left
                    let color = 0,
                        style = 0,
                        seriesHeight = 0
                    for (let i = 0; i < count; i++) {
                        if (i === 0 || random() < 0.63) {
                            color =
                                bindings[Math.floor(random() * bindings.length)]
                            style = Math.floor(random() * styles.length)
                            seriesHeight =
                                bookHeight(library) * (0.7 + random() * 0.26)
                        }
                        const pitch = weights[i] * scale
                        const h = seriesHeight + 0.035 * random()
                        styles[style].push({
                            x: center + cursor + pitch / 2,
                            y: bottom + h / 2,
                            z,
                            width: pitch - 0.012,
                            height: h,
                            depth: depth * (1.68 + random() * 0.28),
                            color,
                            rank:
                                ((backwards ? count - 1 - i : i) + random()) /
                                count,
                            shelf: row * shelvesPerCase + level,
                        })
                        cursor += pitch
                    }
                }
            }
        }
        batches.push(...styles)
    }
    return batches
}

export function decorativeBooks(
    scene: THREE.Scene,
    library: Library,
    startX: number,
    startZ: number,
) {
    const group = new THREE.Group()
    group.name = 'Decorative books'
    const geometry = new THREE.BoxGeometry()
    const uv = geometry.attributes.uv
    const normals = geometry.attributes.normal
    for (let i = 0; i < uv.count; i++) {
        const v = uv.getY(i)
        uv.setY(
            i,
            Math.abs(normals.getY(i)) > 0.5 ? 0.9375 + v * 0.0625 : v * 0.932,
        )
    }
    const materials = [0, 1, 2].map(binding)
    const batches = generate(library, startX, startZ).map((slots, i) => {
        slots.sort((a, b) => a.rank - b.rank)
        const mesh = new THREE.InstancedMesh(
            geometry,
            materials[i % 3],
            slots.length,
        )
        // Scene-wide picking (including Complex's TV) must ignore these props.
        mesh.raycast = () => {}
        group.add(mesh)
        return { mesh, slots, available: 0 }
    })
    scene.add(group)
    const transform = new THREE.Matrix4()
    const tint = new THREE.Color()
    let percent = 0
    function occupancy(value: number) {
        percent = THREE.MathUtils.clamp(value, 0, 100)
        group.visible = percent > 0
        for (const batch of batches)
            batch.mesh.count = Math.round((batch.available * percent) / 100)
    }
    let lastSeats: Set<string> | undefined
    function reserve(positions: Iterable<THREE.Vector3>) {
        const occupied = new Map<number, number[]>()
        const seats = new Set<string>()
        for (const p of positions) {
            const row = Math.round((p.z - startZ) / rowPitchZ(library))
            const level = Math.floor(
                (p.y * shelvesPerCase) / library.bookcase.height,
            )
            if (level < 0 || level >= shelvesPerCase) continue
            const key = row * shelvesPerCase + level
            const seat = key + '/' + p.x
            if (seats.has(seat)) continue
            seats.add(seat)
            if (!occupied.has(key)) occupied.set(key, [])
            occupied.get(key)!.push(p.x)
        }
        // Most sorts simply permute the books within the same shelf positions.
        if (
            lastSeats &&
            lastSeats.size === seats.size &&
            [...seats].every((s) => lastSeats!.has(s))
        )
            return
        lastSeats = seats
        for (const batch of batches) {
            const { mesh, slots } = batch
            let count = 0
            for (const slot of slots) {
                if (
                    occupied
                        .get(slot.shelf)
                        ?.some(
                            (x) => Math.abs(x - slot.x) < 0.3 + slot.width / 2,
                        )
                )
                    continue
                transform
                    .makeScale(slot.width, slot.height, slot.depth)
                    .setPosition(slot.x, slot.y, slot.z)
                mesh.setMatrixAt(count, transform)
                mesh.setColorAt(count++, tint.setHex(slot.color))
            }
            mesh.instanceMatrix.needsUpdate = true
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
            batch.available = mesh.count = count
            // Bound the full set so the slider can reveal more without clipping.
            mesh.computeBoundingSphere()
        }
        occupancy(percent)
    }
    return { occupancy, reserve }
}
