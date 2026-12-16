import anatomy from '../data/infographics/computer-anatomy.json'
import { describe, expect, it } from 'vitest'
import data from '../data/infographics/history-of-computing.json'
import {
    compileDefinition,
    navigate3D,
    select,
    validId,
} from '../src/drawing/infographics/definition'

const chart = compileDefinition(data, data.id)
const at = (id: string) => select(chart.items.find((e) => e.id === id)!)
const move = (id: string, ...keys: string[]) =>
    keys.reduce((v, k) => navigate3D(chart, v, k), at(id))
describe('JSON 3D charts', () => {
    it('places every milestone in one of three planes with five-year buckets', () => {
        expect(chart.items.length).toBe(33)
        expect(chart.definition.links.length).toBe(30)
        expect(at('unix').item).toMatchObject({
            plane: 1,
            row: 4,
            col: 0,
            value: 1969,
        })
        expect(at('mosaic').item).toMatchObject({
            plane: 2,
            row: 9,
            col: 3,
            value: 1993,
        })
    })
    it('supports other coordinate vocabularies and origins', () => {
        const other = compileDefinition(
            {
                version: 1,
                id: 'art',
                title: 'Art',
                axes: {
                    x: {
                        field: 'style',
                        label: 'Style',
                        values: ['Minimal'],
                        spacing: 9,
                    },
                    y: {
                        field: 'score',
                        label: 'Rating',
                        step: 2,
                        origin: 10,
                        spacing: 3,
                    },
                    z: {
                        field: 'medium',
                        label: 'Medium',
                        values: ['Oil'],
                        colors: ['#001122'],
                        spacing: 40,
                    },
                },
                entities: [
                    {
                        id: 'one',
                        title: 'Work',
                        description: 'First work',
                        coordinates: {
                            style: 'Minimal',
                            medium: 'Oil',
                            score: 9,
                        },
                    },
                ],
                links: [],
            },
            'art',
        )
        expect(other.items[0].row).toBe(-1)
    })
    it('rejects unsafe paths, undefined links, duplicate slots and invalid axes', () => {
        for (const id of ['../a', 'a/b', 'a?b', '%2e%2e', 'a.json', ''])
            expect(validId(id)).toBe(false)
        expect(() => compileDefinition(data, 'wrong')).toThrow()
        expect(() =>
            compileDefinition(
                {
                    ...data,
                    links: [{ from: 'linux', to: 'missing', relation: 'uses' }],
                },
                data.id,
            ),
        ).toThrow(/relationship/)
        expect(() =>
            compileDefinition(
                {
                    ...data,
                    entities: [
                        ...data.entities,
                        { ...data.entities[0], id: 'copy' },
                    ],
                },
                data.id,
            ),
        ).toThrow(/Overlapping/)
        expect(() =>
            compileDefinition(
                {
                    ...data,
                    axes: { ...data.axes, y: { ...data.axes.y, step: 0 } },
                },
                data.id,
            ),
        ).toThrow(/numeric/)
    })
    it('moves between neighboring domains, periods and planes', () => {
        expect(move('ctss', 'ArrowRight').item.id).toBe('ascii')
        expect(move('basic', '1').item.id).toBe('ctss')
        expect(move('ctss', 'ArrowDown').item.id).toBe('unix')
        expect(move('unix', 'PageDown').item.id).toBe('eliza')
        expect(move('unix', 'Shift1').item.plane).toBe(0)
        expect(move('unix', 'PageDown', 'PageDown').item.plane).toBe(2)
    })
    it('steps out and in without losing the current position', () => {
        expect(move('unix', 'Escape', 'PageDown').kind).toBe('plane')
        expect(move('unix', 'Escape', 'Escape').kind).toBe('overview')
        expect(move('unix', 'Home', 'Enter', 'Enter')).toEqual(at('unix'))
    })
})

describe('computer anatomy', () => {
    const model = compileDefinition(anatomy, anatomy.id)
    it('keeps the same operation and stage across five layers', () => {
        expect(model.items).toHaveLength(40)
        expect(model.definition.links).toHaveLength(47)
        let v = select(model.items.find((e) => e.id === 'compute')!)
        for (const id of ['assemble', 'addi', 'alu', 'carry']) {
            v = navigate3D(model, v, 'PageDown')
            expect(v.item.id).toBe(id)
            expect(v.item.col).toBe(1)
            expect(v.item.row).toBe(2)
        }
        expect(navigate3D(model, v, 'PageUp').item.id).toBe('alu')
    })
    it('has a direct cache hit and a device path, with every entry reachable from Start', () => {
        const links = anatomy.links
        expect(
            links
                .filter((l) => l.from === 'page')
                .map((l) => l.to)
                .sort(),
        ).toEqual(['copy', 'device'])
        const visited = new Set([anatomy.intro.start])
        for (const id of visited)
            for (const l of links) {
                if (l.from === id) visited.add(l.to)
                if (l.to === id) visited.add(l.from)
            }
        expect(visited.size).toBe(model.items.length)
    })
    it('rejects absent stage names and broken starting points', () => {
        const axes = {
            ...anatomy.axes,
            y: { ...anatomy.axes.y, labels: ['Input'] },
        }
        expect(() =>
            compileDefinition({ ...anatomy, axes }, anatomy.id),
        ).toThrow(/row label/)
        expect(() =>
            compileDefinition(
                { ...anatomy, intro: { text: 'Start', start: 'unknown' } },
                anatomy.id,
            ),
        ).toThrow(/introduction/)
    })
})
