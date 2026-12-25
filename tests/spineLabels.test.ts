import { expect, it, vi } from 'vitest'
import {
    BoxGeometry,
    Mesh,
    Group,
    MeshBasicMaterial,
    PerspectiveCamera,
    Scene,
    type WebGLRenderer,
} from 'three'
import { spineLabels } from '../src/drawing/library/spineLabels'
import type { Resource } from '../src/drawing/library/types'

it('bounds spine work for a dense collection and releases both faces when disabled', () => {
    const scene = new Scene()
    const camera = new PerspectiveCamera()
    const geometry = new BoxGeometry()
    const material = new MeshBasicMaterial()
    const books = new Map<Resource, Mesh>()
    for (let i = 0; i < 500; i++) {
        const resource = { name: 'Book ' + i, author: 'A. Reader' }
        const mesh = new Mesh(geometry, material)
        mesh.position.z = -5 - i / 100
        mesh.userData.resource = resource
        scene.add(mesh)
        books.set(resource, mesh)
    }
    scene.updateMatrixWorld()
    const original = scene.onBeforeRender
    const labels = spineLabels(scene, books, 0.5)
    const context = {
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn(),
        measureText: (s: string) => ({ width: s.length * 10 }),
    }
    const getContext = vi
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue(context as unknown as CanvasRenderingContext2D)
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
    function render() {
        now += 120
        scene.onBeforeRender(
            {} as WebGLRenderer,
            scene,
            camera,
            geometry,
            material,
            new Group(),
        )
    }
    try {
        labels.enable(false)
        render()
        expect(getContext).not.toHaveBeenCalled()
        labels.enable(true)
        render()
        expect(getContext).toHaveBeenCalledTimes(4)
        for (let i = 0; i < 12; i++) render()
        expect(getContext).toHaveBeenCalledTimes(32)
        const text = context.fillText.mock.calls.map((c) => c[0])
        expect(text).toContain('Book 0')
        expect(text).toContain('A. Reader')
        const [front, back] = scene.children[0].children as Mesh[]
        expect(front.material).toBe(back.material)
        expect(back.rotation.y).toBe(Math.PI)
        const dispose = vi.spyOn(
            (front.material as MeshBasicMaterial).map!,
            'dispose',
        )
        labels.enable(false)
        expect(dispose).toHaveBeenCalledOnce()
        expect(scene.children.every((book) => !book.children.length)).toBe(true)
        expect(scene.onBeforeRender).toBe(original)
    } finally {
        labels.dispose()
        getContext.mockRestore()
        clock.mockRestore()
    }
})
