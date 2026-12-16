import { expect, it } from 'vitest'
import * as THREE from 'three'
import {
    philosophySlides,
    philosophyRows,
    influences,
} from '../src/drawing/educational/philosophy'
import { layoutSlides, initial, navigate } from '../src/drawing/slideGrid'

it('retains 49 unique labels and renders all 57 arrows at their destination rows', () => {
    const rows = philosophySlides()
    const names = new Set(rows.flat().map((item) => item.name))
    expect(rows.length).toBe(18)
    expect(names.size).toBe(49)
    expect(Object.keys(influences).every((name) => names.has(name))).toBe(true)
    expect(
        Object.values(influences)
            .flat()
            .every((name) => names.has(name)),
    ).toBe(true)
    const { labels, slides } = layoutSlides(rows, 1, { x: 7.6, y: 2.65 })
    const arrows = labels.children[0].children.filter(
        (child) =>
            child instanceof THREE.Mesh &&
            child.geometry instanceof THREE.ConeGeometry,
    )
    expect(arrows).toHaveLength(57)
    const quine = slides[17][0].bounds
    expect(
        arrows.filter(
            (arrow) => Math.abs(arrow.position.y - quine.max.y) < 0.55,
        ),
    ).toHaveLength(2)
    expect(slides[0][2].bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(
        9 * 7.6,
    )
})
it('skips empty slots and recovers the preferred physical column', () => {
    const slots = philosophyRows.map((row) => Object.keys(row).map(Number))
    const move = (...keys: string[]) =>
        keys.reduce(
            (s, key) =>
                navigate(
                    slots.map((a) => a.length),
                    s,
                    key,
                    slots,
                ),
            { ...initial, preferred: 3 },
        )
    expect(move('ArrowRight')).toMatchObject({ column: 1, preferred: 7 })
    expect(move('3', 'ArrowDown', 'ArrowDown')).toMatchObject({
        row: 2,
        column: 1,
        preferred: 9,
    })
})
