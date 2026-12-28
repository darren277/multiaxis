import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
    smooth,
    stack,
    streamsOf,
    validateRiver,
    widest,
    yearTotal,
} from '../src/drawing/river/layout'

const sample = () =>
    validateRiver(JSON.parse(readFileSync('data/npm_river.json', 'utf8')))
const flat = (value: number, months = 48) => Array(months).fill(value)

describe('river', () => {
    it('reads the sample and keeps each branch together', () => {
        const { branches, streams } = streamsOf(sample().topics)
        expect(branches).toHaveLength(5)
        expect(streams).toHaveLength(28)
        const order = streams.map((s) => s.branch)
        expect(order).toEqual([...order].sort((a, b) => a - b))
    })

    it('shows a steady flow as its yearly amount, up to both ends', () => {
        for (const v of smooth(flat(2))) expect(v).toBeCloseTo(24)
    })

    it('keeps the amount of a single burst, spread around its month', () => {
        const values = flat(0, 61)
        values[30] = 12
        const s = smooth(values)
        expect(s.indexOf(Math.max(...s))).toBe(30)
        expect(s.reduce((a, b) => a + b, 0) / 12).toBeCloseTo(12, 1)
    })

    it('stacks without gaps, around the middle, within the width', () => {
        const edges = stack([flat(1), flat(3), flat(0)], [1, 1, 1], 40, 0)
        expect(edges[0].low[5]).toBeCloseTo(-20)
        expect(edges[0].high[5]).toBeCloseTo(edges[1].low[5])
        expect(edges[2].high[5]).toBeCloseTo(20)
        expect(edges[1].high[5] - edges[1].low[5]).toBeCloseTo(30)
    })

    it('gives a hidden stream no width, and the rest its space', () => {
        const edges = stack([flat(1), flat(3)], [1, 0], 40, 0)
        expect(edges[0].high[0] - edges[0].low[0]).toBeCloseTo(40)
        expect(edges[1].high[0] - edges[1].low[0]).toBeCloseTo(0)
    })

    it('fills the width in shares, except when there is almost nothing', () => {
        const flow = [100, 50, 1, 0]
        const [{ low, high }] = stack([flow], [1], 40, 1)
        expect(high[1] - low[1]).toBeCloseTo(40)
        expect(high[2] - low[2]).toBeCloseTo(10)
        expect(high[3] - low[3]).toBe(0)
    })

    it('finds the widest place and adds up calendar years', () => {
        const flow = flat(1, 60)
        flow[40] = 5
        expect(widest(stack([flow], [1], 10, 0), 0, 0).month).toBe(40)
        expect(yearTotal(flat(1, 30), '2010-04', 2010)).toBe(9)
        expect(yearTotal(flat(1, 30), '2010-04', 2011)).toBe(12)
        expect(yearTotal(flat(1, 30), '2010-04', 2009)).toBe(0)
    })

    it('rejects series of different lengths', () => {
        const data = sample()
        data.topics[1].series!.days.pop()
        expect(() => validateRiver(data)).toThrow('every month')
    })
})
