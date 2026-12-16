import { expect, it } from 'vitest'
import * as THREE from 'three'
import { Group } from '@tweenjs/tween.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
    frame,
    initial,
    layoutSlides,
    navigate,
    presentSlides,
} from '../src/drawing/slideGrid'
import { patterns } from '../src/drawing/educational/networkChart'
import { rows } from '../data/infographics.json'

it('addresses all 27 diagrams in poster order', () => {
    expect(rows.flat()).toEqual(Object.keys(patterns))
    expect(new Set(rows.flat()).size).toBe(27)
})
it('remembers the preferred column across short rows and respects edges', () => {
    const move = (...keys: string[]) =>
        keys.reduce(
            (s, key) =>
                navigate(
                    rows.map((r) => r.length),
                    s,
                    key,
                ),
            initial,
        )
    expect(move('4', 'ArrowDown')).toMatchObject({ row: 1, column: 2 })
    expect(move('4', 'ArrowDown', 'ArrowDown')).toMatchObject({
        row: 2,
        column: 3,
    })
    expect(move('ArrowUp', 'ArrowLeft', '9')).toEqual(initial)
    expect(
        move('ArrowDown', '3', 'ArrowLeft', 'ArrowRight', 'Escape'),
    ).toMatchObject({ row: 1, column: 2, overview: true })
})
const slide = (w: number, h: number) =>
    new THREE.Mesh(new THREE.PlaneGeometry(w, h))
it('centers irregular slides and fits both dimensions at different aspects', () => {
    const wide = slide(12, 2)
    wide.position.set(-50, 30, 0)
    const { slides, overview } = layoutSlides([
        [wide, slide(2, 3)],
        [slide(2, 10)],
    ])
    expect(slides[1][0].bounds.max.y).toBeLessThan(slides[0][1].bounds.min.y)
    for (const aspect of [0.45, 2.4]) {
        const camera = new THREE.PerspectiveCamera(65, aspect)
        for (const bounds of [
            overview,
            ...slides.flat().map((i) => i.bounds),
        ]) {
            const { target, position } = frame(bounds, camera)
            camera.position.copy(position)
            camera.lookAt(target)
            camera.updateMatrixWorld()
            expect(target.clone().project(camera).x).toBeCloseTo(0)
            const corner = bounds.max.clone().project(camera)
            expect(Math.max(corner.x, corner.y)).toBeCloseTo(1 / 1.2)
        }
    }
})
it('cancels interrupted flights and refits on resize', () => {
    const camera = new THREE.PerspectiveCamera(75, 2)
    const controls = new OrbitControls(camera, document.createElement('canvas'))
    const group = new Group()
    const viewer = presentSlides(
        new THREE.Scene(),
        [[slide(8, 5), slide(8, 5)]],
        camera,
        controls,
        group,
    )
    for (const key of ['1', 'ArrowRight'])
        viewer.keydown(new KeyboardEvent('keydown', { key }))
    group.update(performance.now() + 1000)
    expect(controls.target.x).toBeCloseTo(4.5)
    const z = camera.position.z
    camera.aspect = 0.5
    viewer.resize()
    expect(camera.position.z).toBeGreaterThan(z)
    controls.dispose()
})

it('returns from behind the slide without crossing the orbit target', () => {
    const camera = new THREE.PerspectiveCamera(75, 2)
    const controls = new OrbitControls(camera, document.createElement('canvas'))
    const group = new Group()
    const viewer = presentSlides(
        new THREE.Scene(),
        [[slide(8, 5)]],
        camera,
        controls,
        group,
    )
    expect(controls.enableRotate).toBe(true)
    const radius = camera.position.distanceTo(controls.target)
    camera.position.copy(controls.target).z -= radius
    controls.update()
    viewer.keydown(new KeyboardEvent('keydown', { key: '1' }))
    const now = performance.now()
    group.update(now + 240)
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(radius)
    group.update(now + 600)
    expect(camera.position.z).toBeCloseTo(radius)
    controls.dispose()
})

it('picks overview diagrams and titles, ignoring drags and empty space', () => {
    const camera = new THREE.PerspectiveCamera(75, 2)
    const canvas = document.createElement('canvas')
    canvas.getBoundingClientRect = () => new DOMRect(30, 60, 800, 400)
    const controls = new OrbitControls(camera, canvas)
    controls.enabled = false // isolate picking from native pointer capture
    const group = new Group()
    const scene = new THREE.Scene()
    const second = slide(4, 3)
    const title = new THREE.Sprite()
    second.userData.overviewLabel = title
    const viewer = presentSlides(
        scene,
        [[slide(4, 3), second]],
        camera,
        controls,
        group,
    )
    function point(object: THREE.Object3D) {
        camera.updateMatrixWorld()
        const pos = object.getWorldPosition(new THREE.Vector3()).project(camera)
        return [30 + 400 * (1 + pos.x), 60 + 200 * (1 - pos.y)]
    }
    function fire(type: string, [clientX, clientY]: number[]) {
        canvas.dispatchEvent(
            new PointerEvent(type, {
                clientX,
                clientY,
                pointerId: 1,
                isPrimary: true,
                button: 0,
            }),
        )
    }
    const center = point(second)
    const original = controls.target.clone()
    fire('pointerdown', center)
    fire('pointermove', [100, 100])
    fire('pointerup', center)
    fire('pointerdown', [31, 61])
    fire('pointerup', [31, 61])
    group.update(performance.now() + 1000)
    expect(controls.target.equals(original)).toBe(true)
    for (const object of [second, title]) {
        const xy = point(object)
        fire('pointerdown', xy)
        fire('pointerup', xy)
        group.update(performance.now() + 1000)
        expect(controls.target.x).toBeCloseTo(2.5)
        viewer.keydown(new KeyboardEvent('keydown', { key: 'Escape' }))
        group.update(performance.now() + 1000)
    }
    controls.dispose()
})
