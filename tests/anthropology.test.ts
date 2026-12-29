import { expect, it } from 'vitest'
import data from '../data/infographics/anthropology.json'
import {
    ancestry,
    compileDefinition,
    navigate3D,
    select,
} from '../src/drawing/infographics/definition'

it('maps the curriculum onto three navigable module planes', () => {
    const chart = compileDefinition(data, data.id)
    expect(chart.items).toHaveLength(25)
    expect(chart.definition.axes.z.values).toHaveLength(3)
    expect(chart.definition.links).toHaveLength(9)
    const design = chart.items.find((i) => i.id === 'objective-l1-3-b')!
    expect(ancestry(chart, design).map((i) => i.row)).toEqual([0, 1, 2, 3, 4])
    expect(navigate3D(chart, select(design), 'ArrowUp').item.id).toBe(
        'lesson-l1-3',
    )
    expect(data.links).toContainEqual({
        from: 'objective-l1-3-a',
        to: design.id,
        relation: 'Prerequisite for',
        inverse: 'Requires',
    })
})

it('rejects empty inverse labels on directional edges', () => {
    const links = [{ ...data.links[0], inverse: ' ' }]
    expect(() => compileDefinition({ ...data, links }, data.id)).toThrow(
        'Invalid relationship',
    )
})
