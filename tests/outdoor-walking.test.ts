import { expect, it, vi } from 'vitest'
import { PerspectiveCamera, Scene } from 'three'
import {
    setupOutdoorWalking,
    updateOutdoorWalking,
} from '../src/config/walkingControls'
import type { ThreeJSDrawing } from '../src/types'

it('leaves Orbit cameras alone and skips walking physics', () => {
    const camera = new PerspectiveCamera()
    camera.position.set(0, 10, 0)
    const drawing = {
        data: { camera, controls: { object: camera } },
    } as unknown as ThreeJSDrawing
    setupOutdoorWalking(drawing, 15)
    updateOutdoorWalking(drawing)
    expect(camera.position.y).toBe(10)
    expect(drawing.data.collision).toBeUndefined()
})

it.each([15, -20])(
    'walks toward the scene from z=%i and pauses on Escape',
    (startZ) => {
        const camera = new PerspectiveCamera()
        const canvas = document.createElement('canvas')
        const container = document.createElement('div')
        container.appendChild(canvas)
        const controls = {
            object: camera,
            lock: vi.fn(),
            addEventListener: vi.fn(),
        }
        const drawing = {
            data: {
                camera,
                controls,
                renderer: { domElement: canvas },
                scene: new Scene(),
            },
        } as unknown as ThreeJSDrawing
        setupOutdoorWalking(drawing, startZ)
        const collision = drawing.data.collision
        vi.spyOn(collision.clock, 'getDelta').mockReturnValue(1 / 60)
        const press = (code: string) =>
            document.body.dispatchEvent(
                new KeyboardEvent('keydown', { code, bubbles: true }),
            )
        press('KeyW')
        updateOutdoorWalking(drawing)
        expect(Math.abs(camera.position.z)).toBeLessThan(Math.abs(startZ))
        expect(camera.position.y).toBeCloseTo(1.5)
        press('Space')
        updateOutdoorWalking(drawing)
        expect(camera.position.y).toBeGreaterThan(1.5)
        press('Escape')
        const paused = camera.position.clone()
        updateOutdoorWalking(drawing)
        expect(camera.position.equals(paused)).toBe(true)
        expect(container.querySelector('button')?.hidden).toBe(false)
    },
)
