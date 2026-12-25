import { expect, it, vi } from 'vitest'
import { Scene, PerspectiveCamera } from 'three'
import { drawLibrary } from '../src/drawing/library/drawLibrary'
import {
    sortByDewey,
    sortAlphabeticallyByAuthorSurname,
} from '../src/drawing/library/sortResources'
import type { Resource } from '../src/drawing/library/types'

vi.mock('../src/drawing/reusables/drawRoom', () => ({ drawRoom: vi.fn() }))
vi.mock('../src/config/instantiateCollision', () => ({
    instantiateCollision: vi.fn(),
}))
vi.mock('../src/config/walking', () => ({ addObstacle: vi.fn() }))

it('orders fractional Dewey numbers, suffixes and first author surnames', () => {
    const books = [
        { dewey: '005.9 AAA', author: 'Alan Zed' },
        { dewey: '005.12 XYZ', author: 'Ben Allen and Charlie Young' },
        { dewey: '005.12 ABC', author: 'Diane Brown, Ed Cole' },
    ] as Resource[]
    expect(sortByDewey([...books])).toEqual([books[2], books[1], books[0]])
    expect(sortAlphabeticallyByAuthorSurname([...books])).toEqual([
        books[1],
        books[2],
        books[0],
    ])
})

it('reuses book meshes, restores title positions and picks after rearrangement', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    document.body.innerHTML =
        '<div id="ui-container"><div id="resourceOverlay"><button id="overlayCloseButton"></button><h2 id="overlayTitle"></h2><p id="overlayAuthorYear"></p><p id="overlayCatalog"></p><div id="overlayBody"></div></div></div>'
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    const canvas = document.createElement('canvas')
    const controls = { isLocked: true, unlock: vi.fn() }
    drawLibrary(scene, {
        data: { renderer: { domElement: canvas }, camera, controls },
    } as Parameters<typeof drawLibrary>[1])
    const books = scene.children.filter((obj) => obj.userData.resource)
    const original = books.map((book) => book.position.clone())
    const select = document.querySelector('select')!
    const change = (i: number) => {
        select.selectedIndex = i
        select.dispatchEvent(new Event('change'))
    }
    expect(books.length).toBe(8)
    expect(select.options.length).toBe(6)
    for (const i of [1, 2, 3, 4, 5]) {
        change(i)
        expect(books.map((book) => book.position)).not.toEqual(original)
        expect(scene.children.filter((obj) => obj.userData.resource)).toEqual(
            books,
        )
    }
    change(2)
    const first = books.find(
        (book) => book.userData.resource.dewey === '001.4 ADL',
    )!
    expect(first.position.x).toBe(-70)
    camera.position.copy(first.position)
    camera.position.z += 3
    camera.updateMatrixWorld()
    canvas.click()
    expect(controls.unlock).toHaveBeenCalledOnce()
    expect(document.querySelector('#overlayTitle')!.textContent).toBe(
        'How to Read a Book',
    )
    document.getElementById('overlayCloseButton')!.click()
    expect(document.getElementById('resourceOverlay')!.style.display).toBe(
        'none',
    )
    change(0)
    expect(books.map((book) => book.position)).toEqual(original)
    vi.restoreAllMocks()
})
