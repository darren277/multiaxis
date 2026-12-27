import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-ignore plain JavaScript tool without type declarations
import { treeToCoverage } from '../tools/tree-to-coverage.mjs'
import {
    layoutHeaps,
    layoutLand,
    PLOT,
    stonePosition,
    validateCoverage,
} from '../src/drawing/coverage/layout'

const read = (name: string) => JSON.parse(readFileSync('data/' + name, 'utf8'))
const sample = () => validateCoverage(read('philpapers_coverage.json'))
const topic = (id: string, amount?: number) => ({
    id,
    label: id.split('/').pop()!,
    parent: id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : null,
    amount,
})

describe('coverage', () => {
    it('keeps the sample in step with the category tree', () => {
        expect(
            treeToCoverage(read('philpapers.json'), 'PhilPapers categories'),
        ).toEqual(read('philpapers_coverage.json'))
    })

    it('gives every topic its own plot, inside its district', () => {
        const { plots, districts } = layoutLand(sample().topics)
        expect(plots).toHaveLength(49)
        expect(districts).toHaveLength(7)
        for (const [i, a] of plots.entries()) {
            const d = districts[a.district]
            expect(Math.abs(a.x - d.x)).toBeLessThan(d.width / 2)
            expect(Math.abs(a.z - d.z)).toBeLessThan(d.depth / 2)
            for (const b of plots.slice(i + 1))
                expect(
                    Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)),
                ).toBeGreaterThan(PLOT - 0.01)
        }
    })

    it('uses the first level with three or more branches as districts', () => {
        const topics = [
            'S',
            'S/Money',
            'S/Money/Tax',
            'S/Body',
            'S/Body/Sleep',
            'L',
            'L/Phil',
            'L/Phil/Branches',
            'L/Phil/Branches/Ethics',
            'L/Phil/East',
        ].map((id) => topic(id))
        const { plots, districts } = layoutLand(topics)
        expect(districts.map((d) => d.label)).toEqual(['Money', 'Body', 'Phil'])
        expect(plots.map((p) => p.topic.label)).toEqual([
            'Tax',
            'Sleep',
            'Ethics',
            'East',
        ])
    })

    it('keeps the land in place when amounts change', () => {
        const before = layoutLand([topic('a', 1), topic('b', 2), topic('c', 0)])
        const after = layoutLand([topic('a', 90), topic('b', 0), topic('c', 5)])
        expect(after.plots.map((p) => [p.x, p.z])).toEqual(
            before.plots.map((p) => [p.x, p.z]),
        )
    })

    it('stacks stones without overlap, for heaps of any size', () => {
        for (const count of [1, 2, 7, 8, 100, 317]) {
            const spots = Array.from({ length: count }, (_, i) =>
                stonePosition(i, count),
            )
            for (const [i, a] of spots.entries())
                for (const b of spots.slice(i + 1))
                    expect(
                        Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
                    ).toBeGreaterThan(0.8)
        }
    })

    it('puts named heaps first and the rest together', () => {
        const heaps = layoutHeaps(
            {
                version: 1,
                topics: [topic('a')],
                piles: [{ id: 'p', label: 'Landmark', amount: 2 }],
                unplaced: [null, 'p', 'gone', 'p', undefined].map(
                    (pile, i) => ({
                        id: String(i),
                        label: 'x',
                        maybe: ['a'],
                        pile,
                    }),
                ),
            },
            20,
        )
        expect(heaps.map((h) => [h.label, h.items.length])).toEqual([
            ['Landmark', 2],
            ['No clear topic', 3],
        ])
        expect(heaps[0].x).toBeLessThan(heaps[1].x)
    })

    it('rejects unknown topics', () => {
        expect(() =>
            validateCoverage({
                version: 1,
                topics: [topic('a')],
                suggested: [{ id: '1', label: 'x', topic: 'b' }],
            }),
        ).toThrow('Unknown topic: b')
    })
})
