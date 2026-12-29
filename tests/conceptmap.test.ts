import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
    byAxes,
    byGroup,
    bySimilarity,
    DEPTH,
    GAP,
    outOfPlace,
    relatives,
    scaled,
    validateConceptMap,
    WIDTH,
} from '../src/drawing/conceptmap/layout'
import type { ConceptMap, Point } from '../src/drawing/conceptmap/layout'

const books = () =>
    validateConceptMap(
        JSON.parse(readFileSync('data/books_conceptmap.json', 'utf8')),
    )
const closest = (points: Point[]) =>
    Math.min(
        ...points.flatMap((a, i) =>
            points.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)),
        ),
    )
const many = (count: number, groups: number): ConceptMap => ({
    version: 1,
    dimensions: [],
    groups: Array.from({ length: groups }, (_, i) => ({
        id: 'g' + i,
        label: 'g' + i,
    })),
    items: Array.from({ length: count }, (_, i) => ({
        id: String(i),
        label: String(i),
        group: 'g' + (i % groups),
    })),
})

describe('concept map', () => {
    it('gives the same places every time, inside the floor', () => {
        const points = bySimilarity(books())
        expect(points).toEqual(bySimilarity(books()))
        for (const p of points) {
            expect(Math.abs(p.x)).toBeLessThan(WIDTH / 2 + 5)
            expect(Math.abs(p.z)).toBeLessThan(DEPTH / 2 + 5)
        }
        expect(closest(points)).toBeGreaterThan(GAP * 0.7)
    })

    it('uses given positions, and only moves points that would touch', () => {
        const map = many(4, 1)
        map.layouts = {
            similarity: {
                positions: {
                    0: [0, 0],
                    1: [0, 0.001],
                    2: [100, 0],
                    3: [100, 50],
                },
            },
        }
        const p = bySimilarity(map)
        expect(p[2].x - p[0].x).toBeCloseTo(WIDTH, 0)
        expect(p[3].z - p[2].z).toBeCloseTo(WIDTH / 2, 0)
        expect(closest(p)).toBeGreaterThan(GAP * 0.7)
    })

    it('keeps groups apart, whatever their number and size', () => {
        for (const [count, groups] of [
            [16, 5],
            [64, 5],
            [484, 24],
        ]) {
            const { points, discs } = byGroup(many(count, groups))
            expect(points).toHaveLength(count)
            for (const [i, a] of discs.entries())
                for (const b of discs.slice(i + 1))
                    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(
                        a.radius + b.radius,
                    )
            points.forEach((p, i) => {
                const disc = discs.find((d) => d.id === 'g' + (i % groups))!
                expect(Math.hypot(p.x - disc.x, p.z - disc.z)).toBeLessThan(
                    disc.radius,
                )
            })
        }
    })

    it('puts values on the axes, and missing ones beside them', () => {
        const map = books()
        delete map.items[0].values!.year
        const years = scaled(map, 'year')!
        expect([years.low, years.high]).toEqual(['1813', '1898'])
        const points = byAxes(map, 'year', 'words')
        expect(points[0].x).toBeLessThan(-WIDTH / 2)
        for (const p of points.slice(1))
            expect(Math.abs(p.x)).toBeLessThanOrEqual(WIDTH / 2)
    })

    it('finds items whose relatives are in another group', () => {
        const map = many(6, 2) // even ones in g0, odd ones in g1
        map.links = [
            { source: '0', target: '1' },
            { source: '0', target: '3' },
            { source: '0', target: '2' },
            { source: '0', target: '4', kind: 'copy' },
            { source: '1', target: '3' },
            { source: '1', target: '5' },
        ]
        expect(outOfPlace(map)).toEqual([
            { index: 0, group: 'g1', there: 2, of: 3 },
        ])
        map.groups[1].unsorted = true
        expect(outOfPlace(map)).toEqual([])
    })

    it('lists relatives from both ends of a link, closest first', () => {
        const map = many(3, 1)
        map.links = [
            { source: '0', target: '1', weight: 0.4 },
            { source: '2', target: '0', weight: 0.9 },
        ]
        expect(relatives(map)[0].map((r) => r.index)).toEqual([2, 1])
    })

    it('rejects links to unknown items', () => {
        const map = many(2, 1)
        map.links = [{ source: '0', target: 'x' }]
        expect(() => validateConceptMap(map)).toThrow('unknown item')
    })
})
