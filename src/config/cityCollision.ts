import * as THREE from 'three'
import { PhysicsConfig, type WalkingSurface } from './collisionManager'

const radius = 0.29
const stepHeight = 0.32
const cellSize = 2
const footOffsets = [
    [0, 0],
    [0.12, 0],
    [-0.12, 0],
    [0, 0.12],
    [0, -0.12],
]

interface Surface {
    mesh: THREE.Mesh
    positions: THREE.BufferAttribute
}
interface Faces {
    walls: number[]
    floors: number[]
}

function readFace(surface: Surface, offset: number, triangle: THREE.Triangle) {
    const index = surface.mesh.geometry.index
    return triangle.setFromAttributeAndIndices(
        surface.positions,
        index?.getX(offset) ?? offset,
        index?.getX(offset + 1) ?? offset + 1,
        index?.getX(offset + 2) ?? offset + 2,
    )
}

// The export batches unrelated buildings, curbs and props by material.
// Store triangle offsets per cell, keeping a single world-space vertex buffer per mesh.
export class CityCollision implements WalkingSurface {
    private readonly cells = new Map<string, Map<Surface, Faces>>()
    private readonly face = new THREE.Triangle()
    private readonly ray = new THREE.Ray(
        new THREE.Vector3(),
        new THREE.Vector3(0, -1, 0),
    )
    private readonly closest = new THREE.Vector3()
    private readonly probe = new THREE.Vector3()

    constructor(model: THREE.Object3D) {
        model.updateWorldMatrix(true, true)
        model.traverse((mesh) => {
            if (!(mesh instanceof THREE.Mesh)) return
            const geometry = mesh.geometry
            const positions = geometry.attributes.position
                .clone()
                .applyMatrix4(mesh.matrixWorld)
            const surface = { mesh, positions }
            const count = geometry.index?.count ?? positions.count
            const normal = new THREE.Vector3()
            const bounds = new THREE.Box3()
            for (let i = 0; i < count; i += 3) {
                const face = readFace(surface, i, this.face)
                bounds
                    .makeEmpty()
                    .expandByPoint(face.a)
                    .expandByPoint(face.b)
                    .expandByPoint(face.c)
                if (bounds.max.y < 0) continue
                face.getNormal(normal)
                const floor = normal.y >= 0.7
                if (!floor && (normal.y <= -0.7 || bounds.max.y < stepHeight))
                    continue
                // Pad wall cells so a player near a cell edge sees the adjacent wall.
                if (!floor) bounds.expandByScalar(radius)
                for (
                    let x = Math.floor(bounds.min.x / cellSize);
                    x <= Math.floor(bounds.max.x / cellSize);
                    x++
                ) {
                    for (
                        let z = Math.floor(bounds.min.z / cellSize);
                        z <= Math.floor(bounds.max.z / cellSize);
                        z++
                    ) {
                        const key = x + ',' + z
                        let cell = this.cells.get(key)
                        if (!cell) this.cells.set(key, (cell = new Map()))
                        let faces = cell.get(surface)
                        if (!faces)
                            cell.set(
                                surface,
                                (faces = { walls: [], floors: [] }),
                            )
                        ;(floor ? faces.floors : faces.walls).push(i)
                    }
                }
            }
        })
    }

    private nearby(p: THREE.Vector3) {
        return this.cells.get(
            Math.floor(p.x / cellSize) + ',' + Math.floor(p.z / cellSize),
        )
    }

    groundAt(position: THREE.Vector3) {
        // A single ray can land in the seam between the road and a beveled curb.
        for (const [dx, dz] of footOffsets) {
            this.probe.copy(position)
            this.probe.x += dx
            this.probe.z += dz
            const hit = this.floorBelow(this.probe)
            if (hit) return hit
        }
    }

    private floorBelow(position: THREE.Vector3) {
        const cell = this.nearby(position)
        if (!cell) return
        const feet = position.y - PhysicsConfig.PLAYER_SIZE
        this.ray.origin.copy(position).y = feet + stepHeight
        let y = -Infinity
        let object: THREE.Mesh | undefined
        for (const [surface, faces] of cell) {
            for (const i of faces.floors) {
                const { a, b, c } = readFace(surface, i, this.face)
                const hit = this.ray.intersectTriangle(
                    a,
                    b,
                    c,
                    false,
                    this.closest,
                )
                if (
                    hit &&
                    hit.y > y &&
                    hit.y >= feet - PhysicsConfig.STEP_DOWN
                ) {
                    y = hit.y
                    object = surface.mesh
                }
            }
        }
        if (object)
            return {
                object,
                point: new THREE.Vector3(position.x, y, position.z),
            }
    }

    slide(position: THREE.Vector3, velocity: THREE.Vector3, dt: number) {
        const dx = velocity.x * dt,
            dz = velocity.z * dt
        // Never step across a thin, single-sided facade in one frame.
        const steps = Math.ceil(Math.hypot(dx, dz) / (radius * 0.5))
        for (let i = 0; i < steps; i++) {
            position.x += dx / steps
            position.z += dz / steps
            // Resolve a second contact at corners without cancelling tangential motion.
            for (let pass = 0; pass < 4; pass++) {
                if (!this.pushOut(position)) break
            }
        }
    }

    private pushOut(position: THREE.Vector3) {
        const cell = this.nearby(position)
        if (!cell) return false
        let depth = 1e-6
        let pushX = 0
        let pushZ = 0
        const low = position.y - PhysicsConfig.PLAYER_SIZE + stepHeight + radius
        for (const [surface, faces] of cell) {
            for (const i of faces.walls) {
                const face = readFace(surface, i, this.face)
                if (
                    Math.max(face.a.y, face.b.y, face.c.y) < low - radius ||
                    Math.min(face.a.y, face.b.y, face.c.y) > position.y + radius
                )
                    continue
                // Three overlapping spheres from above the curb to eye height.
                for (let n = 0; n < 3; n++) {
                    this.probe.copy(position).y =
                        low + ((position.y - low) * n) / 2
                    face.closestPointToPoint(this.probe, this.closest)
                    const delta = this.probe.sub(this.closest)
                    if (delta.lengthSq() >= radius * radius) continue
                    const distance = Math.hypot(delta.x, delta.z)
                    if (distance < 1e-8) continue
                    const correction =
                        Math.sqrt(radius * radius - delta.y * delta.y) -
                        distance
                    // Resolve the deepest face first. Internal triangle edges
                    // otherwise push the player sideways along flat facades.
                    if (correction <= depth) continue
                    depth = correction
                    pushX = (delta.x * depth) / distance
                    pushZ = (delta.z * depth) / distance
                }
            }
        }
        position.x += pushX
        position.z += pushZ
        return pushX !== 0 || pushZ !== 0
    }
}
