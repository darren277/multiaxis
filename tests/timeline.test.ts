import { it, expect } from 'vitest'
import data from '../data/infographics/history-of-intellectual-development.json'
import {
    compileDefinition,
    navigate3D,
    select,
} from '../src/drawing/infographics/definition'
const chart = compileDefinition(data, data.id)
const at = (id: string) => chart.items.find((i) => i.id === id)!
const go = (id: string, key: string) =>
    navigate3D(chart, select(at(id)), key).item.id

it('aligns decades across centuries and preserves the event date and source', () => {
    expect(chart.items).toHaveLength(46)
    for (const i of chart.items) {
        expect(i.plane).toBe(Math.floor((i.value - 1600) / 100))
        expect(i.row).toBe(Math.floor((i.value % 100) / 10))
        expect(i.source).toBeTruthy()
    }
})
it('follows a discipline across sparse periods in both directions', () => {
    expect(go('darwin', 'ArrowUp')).toBe('sugita')
    expect(go('sugita', 'ArrowDown')).toBe('darwin')
    expect(go('harvey', 'ArrowUp')).toBe('harvey')
    expect(go('darwin', 'PageDown')).toBe('watson')
    expect(go('darwin', 'Shift1')).toBe('hooke')
})
it('finds contemporaries by column, even in different decades', () => {
    expect(go('darwin', 'ArrowLeft')).toBe('maxwell')
    expect(go('darwin', 'ArrowRight')).toBe('lovelace')
    expect(go('darwin', '2')).toBe('boole')
    expect(go('darwin', '6')).toBe('darwin')
})
it('rejects invalid period grids, years and overlapping cards', () => {
    const d = structuredClone(data)
    d.axes.z.starts[1] = 1701
    expect(() => compileDefinition(d, d.id)).toThrow(/periods/)
    d.axes.z.starts[1] = 1700
    for (const year of [1599, 2000, 1687, 1610.5]) {
        d.entities[0].coordinates.year = year
        expect(() => compileDefinition(d, d.id)).toThrow()
    }
})
it('permits comparison in either direction but rejects backward influence', () => {
    const link = {
        from: 'darwin',
        to: 'malthus',
        kind: 'comparison',
        relation: 'Population',
    }
    const compile = () => compileDefinition({ ...data, links: [link] }, data.id)
    expect(compile).not.toThrow()
    for (const kind of ['influence', 'unknown']) {
        link.kind = kind
        expect(compile).toThrow(/influence/)
    }
})
