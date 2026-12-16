import * as T from 'three'
import { it, expect } from 'vitest'
import data from '../data/infographics/structure-of-knowledge.json'
import {
    ancestry,
    compileDefinition,
    navigate3D,
    select,
} from '../src/drawing/infographics/definition'
import { hierarchyScene } from '../src/drawing/infographics/hierarchy'
const chart = compileDefinition(data, data.id)
const at = (id: string) => chart.items.find((i) => i.id === id)!
it('keeps parent paths separate from interdisciplinary relationships', () => {
    expect(chart.items).toHaveLength(50)
    expect(chart.items.filter((i) => !i.parent)).toHaveLength(5)
    for (const item of chart.items)
        expect(ancestry(chart, item)).toHaveLength(item.row + 1)
    expect(ancestry(chart, at('cut')).map((i) => i.id)).toEqual([
        'math',
        'graphs',
        'bridge',
        'cut',
    ])
    expect(data.links).toHaveLength(28)
    for (const link of data.links)
        expect(at(link.from).col).not.toBe(at(link.to).col)
})
it('remembers branches across a shared root and changes lenses by depth', () => {
    const go = (id: string, ...keys: string[]) =>
        keys.reduce((v, k) => navigate3D(chart, v, k), select(at(id))).item.id
    expect(go('math', 'ArrowDown', 'ArrowDown')).toBe('bridge')
    expect(go('degree', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown')).toBe(
        'degree',
    )
    expect(go('bridge', 'PageDown', 'PageDown')).toBe('detour')
    expect(go('weak', 'ArrowUp', 'ArrowUp')).toBe('sociology')
})
it('rejects cycles, broken parent references and skipped levels', () => {
    for (const parent of ['not-in-map', 'cut', 'math']) {
        const copy = structuredClone(data)
        copy.entities.find((i) => i.id === 'bridge')!.parent = parent
        expect(() => compileDefinition(copy, copy.id)).toThrow(/parent/)
    }
})
it('shows context parents only in the isolated plane and filters the tree', () => {
    const scene = new T.Scene()
    const sprites = new Map(chart.items.map((i) => [i, new T.Sprite()]))
    const tree = hierarchyScene(chart, scene, sprites, new Map())
    const visible = (type: string) =>
        scene.children.filter((i) => i.type === type && i.visible).length
    tree.show(select(at('analysis'), 'plane'), 'Both')
    expect(visible('Sprite')).toBe(5)
    expect(visible('Line')).toBe(15)
    tree.show(select(at('analysis'), 'overview'), 'Cross-fields')
    expect(visible('Sprite')).toBe(0)
    expect(visible('Line')).toBe(0)
    tree.show(select(at('analysis'), 'overview'), 'Hierarchy')
    expect(visible('Line')).toBe(45)
})
