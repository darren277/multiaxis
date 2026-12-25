import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { CollisionManager } from '../src/config/collisionManager'

function setup(...keys: string[]) {
    const camera = new PerspectiveCamera()
    const manager = new CollisionManager({
        player: camera,
        targets: { staticBoxes: [], movingMeshes: [], worldMeshes: [] },
    })
    for (const key of keys) manager.keyManager.setKeyState(key, true)
    const update = (dt = 0.1) => manager.update({ object: camera }, dt)
    const forward = () => camera.getWorldDirection(new Vector3())
    return { camera, manager, update, forward }
}

describe('walking camera', () => {
    it('turns around world up from the pitched Complex starting view', () => {
        const { camera, update, forward } = setup('ShiftLeft', 'ArrowLeft')
        camera.position.set(20, 20, 20)
        camera.lookAt(0, 10, 10)
        const before = forward()
        update()
        const expected = before.applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 20)
        expect(forward().distanceTo(expected)).toBeLessThan(1e-8)
        expect(camera.position.x).toBe(20)
        expect(camera.position.z).toBe(20)
    })

    it.each(['ArrowUp', 'ArrowDown'])('limits pitch without moving for %s', (key) => {
        const { camera, update, forward } = setup('ShiftRight', key)
        update(2)
        expect(forward().y).toBeCloseTo(key === 'ArrowUp' ? 1 : -1)
        expect(forward().z).toBeLessThan(0)
        expect(camera.position.z).toBe(0)
    })

    it('keeps WASD active and restores arrow movement on Shift release', () => {
        const { camera, manager, update, forward } = setup('ShiftLeft', 'ArrowRight', 'KeyW')
        update()
        expect(forward().x).toBeGreaterThan(0)
        expect(camera.position.z).toBeLessThan(0)
        manager.keyManager.setKeyState('ShiftLeft', false)
        manager.keyManager.setKeyState('KeyW', false)
        update()
        expect(manager.keyManager.direction.toArray()).toEqual([1, 0, 0])
    })
})
