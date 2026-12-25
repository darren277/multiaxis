import { Group } from '@tweenjs/tween.js'
import { shelfMotion } from '../src/drawing/library/shelfMotion'
import { sortByLcc } from '../src/drawing/library/lcc'
import { physicalLayout } from '../src/drawing/library/physicalLayout'
import { loadCollection } from '../src/drawing/library/loadCollection'
import { afterEach, expect, it, vi } from 'vitest'
import { Scene, PerspectiveCamera, Vector3, Object3D, Mesh } from 'three'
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

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

it('reports invalid rows and HTTP failures', async () => {
    const fetchBooks = vi
        .fn()
        .mockResolvedValueOnce(
            Response.json([
                { name: 'Valid' },
                { name: 'Missing fields', dewey: 123 },
            ]),
        )
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(Response.json([]))
    vi.stubGlobal('fetch', fetchBooks)
    await expect(loadCollection()).rejects.toThrow('Book 2: dewey')
    await expect(loadCollection()).rejects.toThrow('HTTP 404')
    await expect(loadCollection()).resolves.toEqual([])
})

it('reuses book meshes, restores title positions and picks after rearrangement', async () => {
    // Keep the test independent of edits to the user's collection.
    const fetchBooks = vi.fn().mockResolvedValue(
        Response.json([
            { name: 'A title only' },
            {
                name: 'Clean Code',
                author: 'Robert Martin',
                year: 2008,
                dewey: '005.1 MAR',
                lcc: 'QA76.76.D47 M3652',
                personal_rating: 9,
                word_count: 120000,
                physicalLocation: {
                    row: 1,
                    bookcase: 8,
                    shelf: 4,
                    position: 3,
                },
            },
            {
                name: 'How to Read a Book',
                author: 'Mortimer Adler',
                year: 1940,
                dewey: '001.4 ADL',
                personal_rating: 8.5,
                word_count: 50000,
            },
        ]),
    )
    vi.stubGlobal('fetch', fetchBooks)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    document.body.innerHTML =
        '<div id="ui-container"><div id="resourceOverlay"><button id="overlayCloseButton"></button><h2 id="overlayTitle"></h2><p id="overlayAuthorYear"></p><p id="overlayCatalog"></p><p id="overlayLocation"></p><div id="overlayBody"></div></div></div>'
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    const canvas = document.createElement('canvas')
    const controls = {
        isLocked: true,
        unlock: vi.fn(),
        target: new Vector3(),
        update: vi.fn(),
    }
    const collision = { resetMotion: vi.fn() }
    const tweenGroup = new Group()
    await drawLibrary(scene, {
        data: {
            renderer: { domElement: canvas },
            camera,
            controls,
            collision,
            tweenGroup,
        },
    } as Parameters<typeof drawLibrary>[1])
    expect(fetchBooks).toHaveBeenCalledWith('./data/library.json', {
        cache: 'no-store',
    })
    const books = scene.children.filter((obj) => obj.userData.resource)
    const original = books.map((book) => book.position.clone())
    const select = document.querySelector('select')!
    const change = (i: number, settle = true) => {
        select.selectedIndex = i
        select.dispatchEvent(new Event('change'))
        if (settle) tweenGroup.update(performance.now() + 2000)
    }
    expect(books.length).toBe(3)
    const geometry = (books[0] as Mesh).geometry
    geometry.computeBoundingBox()
    expect(geometry.boundingBox!.max.z).toBeCloseTo(0.41)
    expect(geometry.boundingBox!.min.z).toBeCloseTo(-0.91)
    change(2, false)
    expect(books.map((book) => book.position)).toEqual(original)
    tweenGroup.update(performance.now() + 775)
    expect(books.some((book) => book.position.y > 10)).toBe(true)
    const halfway = books.map((book) => book.position.clone())
    change(0, false)
    expect(books.map((book) => book.position)).toEqual(halfway)
    expect(tweenGroup.getAll()).toHaveLength(1)
    tweenGroup.update(performance.now() + 2000)
    expect(tweenGroup.getAll()).toHaveLength(0)
    expect(books.map((book) => book.position)).toEqual(original)
    expect(select.options.length).toBe(8)
    for (const i of [1, 2, 3, 4, 5]) {
        change(i)
        expect(books.map((book) => book.position)).not.toEqual(original)
        expect(scene.children.filter((obj) => obj.userData.resource)).toEqual(
            books,
        )
    }
    change(6)
    const clean = books.find(
        (book) => book.userData.resource.name === 'Clean Code',
    )!
    expect(clean.position.toArray()).toEqual([-2.5, 10 / 12 + 5, 0])
    const saved = books.map((book) => book.position.clone())
    expect(new Set(saved.map((p) => p.toArray().join(','))).size).toBe(3)
    change(2)
    change(6)
    expect(books.map((book) => book.position)).toEqual(saved)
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

    const input = document.querySelector<HTMLInputElement>('#bookSearch input')!
    const search = (query: string) => {
        input.value = query
        input.dispatchEvent(new Event('input'))
    }
    search('absent')
    expect(
        document.querySelector('#bookSearch [role=status]')?.textContent,
    ).toBe('No matching books')
    search('MARTIN 005.1')
    input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    )
    expect(document.querySelector('#overlayTitle')!.textContent).toBe(
        'Clean Code',
    )
    const locate = document.querySelector<HTMLButtonElement>(
        '#resourceOverlay button:last-child',
    )!
    for (const i of [1, 2, 3, 4, 5, 6, 7, 0]) {
        change(i, false)
        locate.click()
        tweenGroup.update(performance.now() + 2000)
        expect(controls.target).toEqual(clean.position)
        expect(camera.position.z).toBe(clean.position.z + 4)
        expect(camera.position.x).toBe(clean.position.x)
        expect(clean.position.clone().project(camera).x).toBeCloseTo(0)
        expect(clean.position.clone().project(camera).y).toBeCloseTo(0)
        expect(select.selectedIndex).toBe(i)
    }
    expect(collision.resetMotion).toHaveBeenCalledTimes(9)
    search('qa76.76.d47m3652')
    document.querySelector<HTMLButtonElement>('#bookSearch button')!.click()
    expect(document.querySelector('#overlayCatalog')!.textContent).toContain(
        'LCC QA76.76.D47 M3652',
    )
    expect(document.querySelector('#overlayCatalog')!.textContent).toContain(
        'Dewey 005.1 MAR',
    )
    search('title only')
    document.querySelector<HTMLButtonElement>('#bookSearch button')!.click()
    expect(document.querySelector('#overlayTitle')!.textContent).toBe(
        'A title only',
    )
    change(7, false)
    expect(tweenGroup.getAll()).toHaveLength(1)
    const position = camera.position.clone()
    const inputFile =
        document.querySelector<HTMLInputElement>('input[type=file]')!
    function openFile(text: string) {
        Object.defineProperty(inputFile, 'files', {
            value: [new File([text], 'local.json')],
            configurable: true,
        })
        inputFile.dispatchEvent(new Event('change'))
    }
    openFile('[{"name":"Private book"}]')
    await vi.waitFor(() =>
        expect(
            scene.children.filter((obj) => obj.userData.resource),
        ).toHaveLength(1),
    )
    expect(tweenGroup.getAll()).toHaveLength(0)
    expect(document.querySelector('select')!.selectedIndex).toBe(7)
    expect(camera.position).toEqual(position)
    expect(document.querySelectorAll('#bookSearch')).toHaveLength(1)
    expect(document.getElementById('resourceOverlay')!.style.display).toBe(
        'none',
    )
    openFile('[{}]')
    await vi.waitFor(() =>
        expect(document.body.textContent).toContain('Book 1'),
    )
    expect(
        scene.children.find((obj) => obj.userData.resource)?.userData.resource
            .name,
    ).toBe('Private book')
    expect(fetchBooks).toHaveBeenCalledTimes(1)
})

it('reserves saved slots before placing missing, invalid and duplicate addresses', () => {
    const location = { row: 2, bookcase: 2, shelf: 6, position: 10 }
    const books = [
        { name: 'Missing' },
        { name: 'Invalid', physicalLocation: { ...location, shelf: 7 } },
        { name: 'Saved', physicalLocation: location },
        { name: 'Duplicate', physicalLocation: { ...location } },
    ] as Resource[]
    const layout = physicalLayout(
        books,
        {
            numberOfRows: 2,
            numberOfCases: 2,
            numberOfFloors: 1,
            spaceBetweenCases: 2,
            spaceBetweenRows: 3,
            bookcase: { width: 10, height: 12, depth: 1 },
        },
        5,
        8,
    )
    expect(layout.get(books[2])).toMatchObject({ x: 21.5, y: 11, z: 12 })
    expect(layout.get(books[0])?.address).toContain('Unassigned')
    for (const i of [1, 3])
        expect(layout.get(books[i])?.address).toContain('Invalid or duplicate')
    expect(
        new Set([...layout.values()].map(({ x, y, z }) => [x, y, z].join(',')))
            .size,
    ).toBe(4)
})

it('orders LC classes, decimal Cutters, years and volumes, then unclassified titles', () => {
    const expected = [
        'Q335 .R86 1995',
        'QA9',
        'QA76.12',
        'QA76.6 .A12',
        'qa 76.6.A2',
        'QA76.76.D47 M12',
        'QA76.76 .D47 M2 1999',
        'QA76.76.D47 M2 2001 v.2',
        'QA76.76.D47 M2 2001 v.10',
        'QA267 .S56',
        'QB1',
    ].map((lcc) => ({ name: lcc, lcc }))
    const missing = [{ name: 'Alpha' }, { name: 'Beta', lcc: 'unknown' }]
    const books = [...expected, ...missing].reverse()
    expect(sortByLcc(books)).toEqual([...expected, ...missing])
    expect(books[0].name).toBe('Beta')
})

it('moves arbitrary nodes along one aisle and respects reduced motion', () => {
    const group = new Group()
    const motion = shelfMotion(group, 10)
    const node = new Object3D()
    const target = new Vector3(10, 2, 0)
    motion.arrange(new Map([[node, target]]), true)
    group.update(performance.now() + 775)
    expect(node.position.x).toBeGreaterThan(0)
    expect(node.position.x).toBeLessThan(10)
    expect(node.position.z).toBeGreaterThan(1)
    group.update(performance.now() + 2000)
    expect(node.position).toEqual(target)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    motion.arrange(new Map([[node, new Vector3()]]), true)
    expect(node.position).toEqual(new Vector3())
    expect(group.getAll()).toHaveLength(0)
})
