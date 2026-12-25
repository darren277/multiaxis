import {
    defaultStyle,
    profiles,
    sheen,
    trims,
} from '../src/drawing/library/bookcaseStyle'
import { expect, it, vi } from 'vitest'
import { Mesh, Raycaster, Vector3, Scene, InstancedMesh, Box3 } from 'three'
import {
    bookHeight,
    woodenCase,
    installBookcases,
} from '../src/drawing/library/bookcases'
import { calculatePositionOfResource } from '../src/drawing/library/calculatePosition'
import type { ThreeJSDrawing } from '../src/threejsDrawing'

const library = {
    bookcase: { width: 10, height: 10, depth: 0.5 },
    numberOfRows: 1,
    numberOfCases: 1,
    spaceBetweenRows: 10,
    spaceBetweenCases: 0,
    numberOfFloors: 1,
}

it.each(profiles)(
    'keeps %s shelves aligned and clear on both faces',
    (profile) => {
        const model = new Mesh(
            woodenCase(library, { ...defaultStyle, profile, panels: true }),
        )
        const ray = new Raycaster()
        const half = bookHeight(library) / 2
        const bounds = new Box3().setFromObject(model)
        expect(bounds.min.y).toBeCloseTo(0)
        expect(bounds.max.y).toBeCloseTo(profile === 'Ornate' ? 10.23 : 10)
        expect(bounds.max.y + half).toBeLessThan(11.1)
        for (let i = 0; i < 6; i++) {
            const { y } = calculatePositionOfResource(
                { name: 'Test' },
                library,
                0,
                0,
                i,
                6,
            )
            for (const x of [
                -4.5, -3.5, -2.5, -1.5, -0.5, 0, 0.5, 1.5, 2.5, 3.5, 4.5,
            ]) {
                for (const z of [-0.3, 0.3]) {
                    ray.set(new Vector3(x, y, z), new Vector3(0, -1, 0))
                    const support = ray.intersectObject(model)[0]
                    expect(support.point.y).toBeGreaterThan(0)
                    expect(support.distance).toBeCloseTo(half, 5)
                    ray.set(new Vector3(x, y, z), new Vector3(0, 1, 0))
                    expect(
                        ray.intersectObject(model)[0].distance,
                    ).toBeGreaterThan(half)
                }
            }
        }
    },
)

it('shares obstacle boxes between modes and places instances at the original row and case offsets', () => {
    const scene = new Scene()
    const staticBoxes: Box3[] = []
    const drawing = { data: { staticBoxes } } as unknown as ThreeJSDrawing
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
        const switchMode = installBookcases(
            scene,
            drawing,
            { ...library, numberOfCases: 2, numberOfRows: 2 },
            -70,
            0,
        )
        const wood = scene.getObjectByName('Wooden bookcases') as InstancedMesh
        const legacy = scene.getObjectByName('Legacy bookcases')!
        expect(wood.count).toBe(4)
        expect(wood.visible).toBe(true)
        expect(legacy.visible).toBe(false)
        expect(staticBoxes).toHaveLength(8)
        const original = staticBoxes.map((box) => box.clone())
        expect(original[0].min.toArray()).toEqual([-75, 0, -0.25])
        expect(original[6].max.toArray()).toEqual([-55, 13, 10.75])
        const originalGeometry = wood.geometry
        const disposed = vi.spyOn(originalGeometry, 'dispose')
        const style = {
            ...defaultStyle,
            sheen: 'Polished',
            trim: 'Brass',
        } as const
        switchMode.setStyle(style)
        expect(wood.geometry).toBe(originalGeometry)
        const [frame, trim] =
            wood.material as import('three').MeshStandardMaterial[]
        expect(frame.roughness).toBe(sheen.Polished)
        expect(trim.metalness).toBe(trims.Brass.metalness)
        expect(trim.map).toBeNull()
        switchMode.setStyle({
            ...style,
            wood: 'Ebony',
            profile: 'Ornate',
            panels: true,
        })
        expect(disposed).toHaveBeenCalledOnce()
        expect(wood.geometry.groups.map((g) => g.materialIndex)).toEqual([0, 1])
        expect(wood.geometry.index!.count).toBeGreaterThan(
            originalGeometry.index!.count,
        )
        switchMode(true)
        expect(wood.visible).toBe(false)
        expect(legacy.visible).toBe(true)
        switchMode(false)
        expect(wood.visible).toBe(true)
        expect(legacy.visible).toBe(false)
        switchMode.setStyle(defaultStyle)
        expect(trim.map).toBe(frame.map)
        expect(trim.metalness).toBe(0)
        expect(staticBoxes).toEqual(original)
    } finally {
        log.mockRestore()
    }
})
