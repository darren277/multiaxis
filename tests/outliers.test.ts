import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
    arrange,
    coprimeStep,
    CORE,
    outliersOf,
    RIM,
    uncrowded,
    validateOutliers,
} from '../src/drawing/outliers/layout'

const sample = () =>
    validateOutliers(
        JSON.parse(readFileSync('data/python_outliers.json', 'utf8')),
    )

describe('outliers', () => {
    it('puts the loneliest at the rim and the best connected in the middle', () => {
        const data = sample()
        const { spots } = arrange(data)
        const first = outliersOf(data)[0]
        expect(data.items[first].label).toBe('this')
        expect(spots[first].radius).toBeCloseTo(RIM)
        expect(Math.min(...spots.map((s) => s.radius))).toBeCloseTo(CORE)
        for (const [i, a] of data.items.entries())
            for (const [j, b] of data.items.entries())
                if (a.near < b.near)
                    expect(spots[i].radius).toBeGreaterThan(spots[j].radius)
    })

    it('keeps each group in its own direction', () => {
        const data = sample()
        const { spots, slices } = arrange(data)
        const turns = data.items.map((_, i) => spots[i].angle)
        const range = slices.map(({ id }) => {
            const mine = turns.filter((_, i) => data.items[i].group === id)
            return [Math.min(...mine), Math.max(...mine)]
        })
        for (let g = 1; g < range.length; g++)
            expect(range[g][0]).toBeGreaterThan(range[g - 1][1])
        expect(slices.reduce((n, s) => n + s.count, 0)).toBe(data.items.length)
    })

    it('gives every outlier its own place, also when all are equal', () => {
        for (const n of [1, 2, 3, 8, 12, 60]) {
            const step = coprimeStep(n)
            const slots = Array.from({ length: n }, (_, k) => (k * step) % n)
            expect(new Set(slots).size).toBe(n)
        }
        const items = ['a', 'b'].map((id) => ({
            id,
            label: id,
            near: 0.5,
            kind: 'k',
        }))
        const { spots } = arrange({
            version: 1,
            kinds: [{ id: 'k', label: 'K' }],
            groups: [],
            items,
        })
        expect(spots.every((s) => Number.isFinite(s.x + s.z))).toBe(true)
        expect(spots[0].angle).not.toBe(spots[1].angle)
    })

    it('hides names that would cover an earlier one', () => {
        const box = (x: number) => ({ x, y: 0, width: 10, height: 2 })
        expect(uncrowded([box(0), box(5), box(11)])).toEqual([
            true,
            false,
            true,
        ])
    })

    it('rejects files it cannot draw', () => {
        const wrong = (change: (d: any) => void) => {
            const data = sample()
            change(data)
            return () => validateOutliers(data)
        }
        expect(() => validateOutliers({ version: 1 })).toThrow('"kinds"')
        expect(wrong((d) => (d.items[0].near = null))).toThrow('near')
        expect(wrong((d) => (d.items[0].kind = 'x'))).toThrow('unknown kind')
        expect(wrong((d) => (d.items[1].id = d.items[0].id))).toThrow('same id')
        expect(wrong((d) => (d.items[0].relatives = [{ item: 'x' }]))).toThrow(
            'unknown relative',
        )
    })
})
