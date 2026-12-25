import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-ignore plain JavaScript tool without type declarations
import * as tool from '../tools/convert-map.mjs'
import { validateCollection } from '../src/drawing/library/loadCollection'

const read = (name: string) => JSON.parse(readFileSync('data/' + name, 'utf8'))
const books = () => read('books-map.json')

describe('collection maps', () => {
    it('keeps the committed samples in step with the tool', () => {
        const map = tool.validateMap(books())
        expect(tool.toForce3d(map)).toEqual(read('books_force3d.json'))
        expect(tool.toMultiaxis(map)).toEqual(read('books_multiaxis.json'))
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
            tool.toMultiaxis(map).points[0][4].htmlContent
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
})
