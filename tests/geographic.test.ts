import { it, expect } from 'vitest'
import data from '../data/infographics/history-of-civilization.json'
import {
    compileDefinition,
    periodIndex,
    navigate3D,
    select,
} from '../src/drawing/infographics/definition'

const chart = compileDefinition(data, data.id)
const at = (id: string) => select(chart.items.find((i) => i.id === id)!)
const move = (id: string, ...keys: string[]) =>
    keys.reduce((view, key) => navigate3D(chart, view, key), at(id))
it('assigns signed years to periods with inclusive lower bounds', () => {
    const starts = data.axes.z.starts
    expect(
        [
            -3301, -3300, -1001, -1000, -1, 1, 499, 500, 1199, 1200, 1799, 1800,
        ].map((v) => periodIndex(starts, v)),
    ).toEqual([-1, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 4])
    expect(
        starts.map((_, p) => chart.items.filter((i) => i.plane === p).length),
    ).toEqual([6, 6, 6, 6, 6])
})
it('uses longitude east and latitude north and skips unoccupied locations', () => {
    expect(at('caral').item.col).toBeLessThan(0)
    expect(at('caral').item.row).toBeGreaterThan(0)
    expect(move('giza', 'ArrowRight').item.id).toBe('indus')
    expect(move('giza', 'ArrowUp').item.id).toBe('stonehenge')
    expect(move('giza', '1').item.id).toBe('caral')
})
it('keeps a geographic anchor while scrubbing time and resets it on site selection', () => {
    expect(move('giza', 'PageDown').item.id).toBe('petra')
    expect(
        move('giza', 'PageDown', 'PageDown', 'PageUp', 'PageUp').item.id,
    ).toBe('giza')
    expect(move('caral', 'Shift4').item.id).toBe('machu-picchu')
    expect(move('caral', 'Shift4', 'Shift5', 'Shift1').item.id).toBe('caral')
    expect(move('caral', 'Shift4', 'ArrowRight').anchor).toBeUndefined()
})
it('finds a site across the antimeridian', () => {
    const entities = data.entities
        .slice(0, 3)
        .map((e, i) => ({
            ...e,
            coordinates: {
                year: i ? 50 : -2500,
                longitude: [179, 160, -179][i],
                latitude: 0,
            },
        }))
    const z = {
        ...data.axes.z,
        starts: [-3000, 1],
        values: ['Early', 'Late'],
        colors: ['#ffffff', '#000000'],
    }
    const map = compileDefinition(
        {
            ...data,
            axes: { ...data.axes, z },
            intro: undefined,
            entities,
            links: [],
        },
        data.id,
    )
    expect(navigate3D(map, select(map.items[0]), 'PageDown').item.col).toBe(
        -179,
    )
})
it('rejects impossible locations, year zero and reversed periods', () => {
    for (const change of [
        { latitude: -91 },
        { longitude: 181 },
        { year: 0 },
        { year: -4000 },
    ]) {
        const copy = structuredClone(data)
        Object.assign(copy.entities[0].coordinates, change)
        expect(() => compileDefinition(copy, data.id)).toThrow()
    }
    const copy = structuredClone(data)
    copy.axes.z.starts.reverse()
    expect(() => compileDefinition(copy, data.id)).toThrow(/chronological/)
})
