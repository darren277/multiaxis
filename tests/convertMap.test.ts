import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-ignore plain JavaScript tool without type declarations
import * as tool from '../tools/convert-map.mjs'
import { compileDefinition } from '../src/drawing/infographics/definition'
import { validateCollection } from '../src/drawing/library/loadCollection'

const read = (name: string) => JSON.parse(readFileSync('data/' + name, 'utf8'))
const books = () => read('books-map.json')

describe('collection maps', () => {
    it('keeps the committed samples in step with the tool', () => {
        const map = tool.validateMap(books())
        expect(tool.toForce3d(map)).toEqual(read('books_force3d.json'))
        expect(tool.toMultiaxis(map)).toEqual(read('books_multiaxis.json'))
        expect(tool.toAdventure(map)).toEqual(read('books_adventure.json'))
        expect(JSON.parse(JSON.stringify(tool.toConceptMap(map)))).toEqual(
            read('books_conceptmap.json'),
        )
        expect(tool.toTimeline(map, 'books')).toEqual(
            read('infographics/books.json'),
        )
    })

    it('makes a collection the Library accepts, one bookcase per group', () => {
        const map = books()
        const shelves = tool.toLibrary(map)
        expect(validateCollection(shelves)).toHaveLength(map.items.length)
        const address = shelves.map((b: any) =>
            JSON.stringify(b.physicalLocation),
        )
        expect(new Set(address).size).toBe(shelves.length)
        expect(
            new Set(shelves.map((b: any) => b.physicalLocation.bookcase)).size,
        ).toBe(map.groups.length)
    })

    it('escapes titles that contain markup', () => {
        const map = books()
        map.items[0].label = '<img src=x onerror=alert(1)>'
        const text =
            JSON.stringify(tool.toForce3d(map).nodes[0].tooltip) +
            tool.toMultiaxis(map).points[0][4].htmlContent +
            JSON.stringify(tool.toAdventure(map))
        expect(text).not.toContain('<img')
    })

    it('leaves out and counts items without a value on an axis', () => {
        const map = books()
        delete map.items[3].values.chapters
        const chart = tool.toMultiaxis(map)
        expect(chart.omitted).toBe(1)
        for (const point of chart.points)
            for (const v of point.slice(0, 3)) {
                expect(v).toBeGreaterThanOrEqual(0)
                expect(v).toBeLessThanOrEqual(100)
            }
    })

    it('names private output so that git ignores it', () => {
        expect(
            tool.outputName('x/wisdom_map_local.json', 'force3d', false),
        ).toBe('wisdom_force3d_local.json')
        expect(tool.outputName('data/books-map.json', 'force3d', true)).toBe(
            'books_force3d.json',
        )
    })

    it('rejects broken maps and unknown axes', () => {
        const map = books()
        map.links.push({ source: 'emma', target: 'nowhere' })
        expect(() => tool.validateMap(map)).toThrow('nowhere')
        expect(() => tool.toMultiaxis(books(), ['year', 'words', 'x'])).toThrow(
            'No dimension "x"',
        )
    })

    it('lets Adventure reach every item with the down arrow', () => {
        const { sceneItems } = tool.toAdventure(books())
        const steps = new Map(sceneItems.map((s: any) => [s.id, s.choices]))
        const seen = new Set<string>()
        let at = sceneItems[0].id
        while (!seen.has(at)) {
            seen.add(at)
            at = (steps.get(at) as any).down
        }
        expect(seen.size).toBe(sceneItems.length)
        for (const choices of steps.values())
            for (const id of Object.values(choices as object))
                expect(steps.has(id)).toBe(true)
        const spots = sceneItems.map((s: any) => JSON.stringify(s.position))
        expect(new Set(spots).size).toBe(spots.length)
    })

    it('leads left to another group, and names copies without visiting them', () => {
        const map = books()
        map.links.push({ source: 'emma', target: 'dracula', kind: 'copy' })
        const { sceneItems } = tool.toAdventure(map)
        const group = new Map(map.items.map((i: any) => [i.id, i.group]))
        for (const { id, choices } of sceneItems)
            if (choices.left)
                expect(group.get(choices.left)).not.toBe(group.get(id))
        const emma = sceneItems.find((s: any) => s.id === 'emma')
        expect(emma.caption).toContain('Same text as: Dracula')
        expect([emma.choices.up, emma.choices.right]).not.toContain('dracula')
    })

    it('puts items of one group and year on a single timeline card', () => {
        const map = books()
        for (const item of map.items.slice(0, 3)) item.values.year = 2018
        map.items[3].values.year = 2006
        map.items = map.items.slice(0, 4)
        map.links = map.links.filter(
            (l: any) =>
                map.items.some((i: any) => i.id === l.source) &&
                map.items.some((i: any) => i.id === l.target),
        )
        const { items } = compileDefinition(tool.toTimeline(map, 'x'), 'x')
        expect(items).toHaveLength(2)
        expect(items.find((i) => i.value === 2018)!.description).toContain(
            'Emma',
        )
    })

    it('makes a valid timeline for spans from a few years to millennia', () => {
        for (const [first, gap] of [
            [2021, 1],
            [2003, 1.5],
            [1500, 30],
            [100, 120],
        ]) {
            const map = books()
            map.items.forEach((item: any, i: number) => {
                item.values.year = Math.round(first + i * gap)
            })
            const chart = compileDefinition(tool.toTimeline(map, 'x'), 'x')
            expect(chart.items.length).toBeGreaterThan(1)
        }
    })

    it('makes no timeline without years', () => {
        const map = books()
        map.dimensions = map.dimensions.filter((d: any) => d.unit !== 'year')
        expect(tool.toTimeline(map, 'x')).toBeUndefined()
    })
})
