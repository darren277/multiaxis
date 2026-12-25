import { Box3, InstancedMesh, Matrix4, Raycaster, Scene, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { decorativeBooks } from '../src/drawing/library/decorativeBooks'
import { baseHeight, shelfBays } from '../src/drawing/library/bookcases'

const library = {
    bookcase: { width: 10, height: 10, depth: 0.5 },
    numberOfRows: 2,
    numberOfCases: 1,
    spaceBetweenRows: 10,
    spaceBetweenCases: 0,
    numberOfFloors: 1,
}

function demo() {
    const scene = new Scene()
    const decor = decorativeBooks(scene, library, 0, 0)
    const group = scene.getObjectByName('Decorative books')!
    const batches = group.children as InstancedMesh[]
    function boxes() {
        const matrix = new Matrix4()
        return batches.flatMap((mesh) =>
            Array.from({ length: mesh.count }, (_, i) => {
                mesh.getMatrixAt(i, matrix)
                return new Box3(
                    new Vector3(-0.5, -0.5, -0.5),
                    new Vector3(0.5, 0.5, 0.5),
                ).applyMatrix4(matrix)
            }),
        )
    }
    decor.reserve([])
    return { decor, group, boxes, batches }
}

it('scales occupancy without rebuilding instances or changing the seeded layout', () => {
    const { decor, group, boxes, batches } = demo()
    expect(group.visible).toBe(false)
    decor.occupancy(100)
    const full = boxes()
    expect(full.length).toBeGreaterThan(250)
    expect(batches).toHaveLength(6)
    const versions = batches.map((m) => m.instanceMatrix.version)
    decor.occupancy(50)
    expect(Math.abs(boxes().length - full.length / 2)).toBeLessThanOrEqual(3)
    decor.occupancy(0)
    expect(boxes()).toHaveLength(0)
    decor.occupancy(100)
    expect(batches.map((m) => m.instanceMatrix.version)).toEqual(versions)
    const other = demo()
    other.decor.occupancy(100)
    expect(other.boxes()).toEqual(full)
    expect(
        new Raycaster(
            new Vector3(0, 1, 3),
            new Vector3(0, 0, -1),
        ).intersectObject(group),
    ).toHaveLength(0)
})

it('reserves both aisles, shelf dividers and collection positions until released', () => {
    const { decor, boxes } = demo()
    decor.occupancy(100)
    const full = boxes()
    const positions = [
        new Vector3(0, 5 / 6, 0),
        new Vector3(-4.5, 55 / 6, 10.5),
    ]
    decor.reserve(positions)
    const available = boxes()
    expect(available.length).toBeLessThan(full.length)
    for (const box of available) {
        const level = Math.round(((box.min.y - baseHeight) * 6) / 10)
        expect(box.min.y).toBeCloseTo(baseHeight + (level * 10) / 6, 5)
        expect(box.max.y).toBeLessThan(((level + 1) * 10) / 6)
        expect(
            shelfBays(library).some(
                ([l, r]) => box.min.x >= l && box.max.x <= r,
            ),
        ).toBe(true)
        for (const p of positions) {
            const actual = new Box3().setFromCenterAndSize(
                p.clone().add(new Vector3(0, 0, -0.25)),
                new Vector3(0.49, 1.35, 1.34),
            )
            expect(box.intersectsBox(actual)).toBe(false)
        }
    }
    decor.reserve([])
    expect(boxes()).toEqual(full)
})
