import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
    amountAt,
    heightOf,
    layoutLots,
    litAt,
    planCity,
    squarify,
    validateCity,
    walk,
} from '../src/drawing/datacity/layout'
import type { Rect } from '../src/drawing/datacity/layout'

const sample = () =>
    validateCity(JSON.parse(readFileSync('data/npm_city.json', 'utf8')))
const within = (a: Rect, b: Rect) =>
    a.x >= b.x - 1e-6 &&
    a.z >= b.z - 1e-6 &&
    a.x + a.w <= b.x + b.w + 1e-6 &&
    a.z + a.d <= b.z + b.d + 1e-6
const overlap = (a: Rect, b: Rect) =>
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 &&
    Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z) > 1e-6

describe('datacity', () => {
    it('grows between years and lights what is recent', () => {
        const amounts = [4, 0, 0, 0, 4] // 2010 to 2014
        expect(amountAt(amounts, 2010, 2010)).toBe(4)
        expect(amountAt(amounts, 2010, 2013.5)).toBe(6)
        expect(amountAt(amounts, 2010, 2014)).toBe(8)
        expect(litAt(amounts, 2010, 2010)).toBe(1)
        expect(litAt(amounts, 2010, 2013)).toBe(0)
        expect(litAt(amounts, 2010, 2014)).toBe(0.5)
        expect(litAt([0, 1], 2010, 2010)).toBe(0)
    })

    it('makes more things taller, and nothing flat', () => {
        expect(heightOf(0)).toBe(0)
        expect(heightOf(1)).toBeGreaterThan(3)
        expect(heightOf(6000)).toBeGreaterThan(heightOf(60) * 3)
        expect(heightOf(6000)).toBeLessThan(150)
    })

    it('fills the ground with a treemap in proportion', () => {
        const area = { x: 5, z: -3, w: 60, d: 30 }
        const weights = [10, 1, 5, 3, 3, 8]
        const rects = squarify(weights, area)
        rects.forEach((r, i) => {
            expect(within(r, area)).toBe(true)
            expect(r.w * r.d).toBeCloseTo((weights[i] / 30) * 1800)
            for (const other of rects.slice(i + 1))
                expect(overlap(r, other)).toBe(false)
        })
    })

    it('gives every building a street', () => {
        const area = { x: 0, z: 0, w: 60, d: 60 }
        const lots = layoutLots(Array(20).fill(1), area)
        for (const { lot, front } of lots) {
            const edge = front > 0 ? lot.z + lot.d : lot.z
            const beyond = {
                x: lot.x,
                z: front > 0 ? edge : edge - 2,
                w: lot.w,
                d: 2,
            }
            expect(lots.some((o) => overlap(o.lot, beyond))).toBe(false)
        }
    })

    it('plans the sample without overlaps', () => {
        const data = sample()
        const plan = planCity(data)
        const slab = new Map(plan.blocks.map((b) => [b.index, b.rect]))
        const bodies = plan.buildings.map((p) => ({
            x: p.x - p.w / 2,
            z: p.z - p.d / 2,
            w: p.w,
            d: p.d,
        }))
        expect(bodies).toHaveLength(data.buildings.length)
        bodies.forEach((b, i) => {
            expect(Math.min(b.w, b.d)).toBeGreaterThan(2)
            const block = data.blocks.findIndex(
                (k) => k.id === data.buildings[i].block,
            )
            expect(within(b, slab.get(block)!)).toBe(true)
            for (const other of bodies.slice(i + 1))
                expect(overlap(b, other)).toBe(false)
        })
    })

    it('stops walkers at walls, lets them slide, and frees them', () => {
        const wall = [{ x: 0, z: -5, w: 10, d: 10 }]
        const edge = { width: 100, depth: 100 }
        const at = { x: -1, z: 0 }
        walk(at, { x: 0.5, z: 1 }, wall, edge)
        expect(at).toEqual({ x: -1, z: 1 })
        const buried = { x: 5, z: 0 }
        walk(buried, { x: 1, z: 0 }, wall, edge)
        expect(buried.x).toBe(6)
        const far = { x: 69, z: 0 }
        walk(far, { x: 50, z: 0 }, wall, edge)
        expect(far.x).toBe(70)
    })

    it('rejects files it cannot draw', () => {
        const wrong = (change: (d: any) => void) => {
            const data = sample()
            change(data)
            return () => validateCity(data)
        }
        expect(() => validateCity({ version: 1 })).toThrow('"start"')
        expect(wrong((d) => d.buildings[0].amounts.pop())).toThrow('per year')
        expect(wrong((d) => (d.buildings[0].block = 'x'))).toThrow(
            'unknown block',
        )
        expect(wrong((d) => (d.buildings[1].id = d.buildings[0].id))).toThrow(
            'Two buildings',
        )
    })
})
