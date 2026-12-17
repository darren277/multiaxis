import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CityCollision } from '../src/config/cityCollision'
import { CollisionSystem, PhysicsConfig } from '../src/config/collisionManager'

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
function wall() {
    return new THREE.Mesh(new THREE.PlaneGeometry(20, 12))
}

describe('City walking', () => {
    it('blocks thin walls from either side even during a jump or a long frame', () => {
        const surface = new CityCollision(wall())
        for (const side of [-1, 1]) {
            const p = vec(0, 4, side * 0.55)
            surface.slide(p, vec(0, 0, -side * 20), 0.05)
            expect(p.z * side).toBeCloseTo(0.29)
            expect(p.y).toBe(4)
            surface.slide(p, vec(0, 0, side * 20), 0.05)
            expect(p.z * side).toBeGreaterThan(1)
        }
    })

    it('slides along transformed angled walls without filling the surrounding space', () => {
        const block = new THREE.Group()
        block.position.set(4, 0, -3)
        block.rotation.y = Math.PI / 4
        const facade = wall()
        facade.geometry = facade.geometry.toNonIndexed()
        block.add(facade)
        const surface = new CityCollision(block)
        const p = block.localToWorld(vec(-1, 1.5, 0.5))
        surface.slide(p, vec(2, 0, -2).applyQuaternion(block.quaternion), 1)
        block.worldToLocal(p)
        expect(p.x).toBeCloseTo(1)
        expect(p.z).toBeCloseTo(0.29)
    })

    it('stops at inside corners without trapping the player', () => {
        const second = wall()
        second.rotation.y = Math.PI / 2
        const surface = new CityCollision(new THREE.Group().add(wall(), second))
        const p = vec(1, 1.5, 1)
        surface.slide(p, vec(-4, 0, -4), 1)
        expect(p.x).toBeCloseTo(0.29)
        expect(p.z).toBeCloseTo(0.29)
        surface.slide(p, vec(1, 0, 0), 1)
        expect(p.x).toBeCloseTo(1.29)
    })

    it('crosses a curb seam, follows a ramp and steps down again', () => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(2, 0.18, 4))
        curb.position.set(1.04, 0.09, 0)
        const ramp = new THREE.Mesh(new THREE.PlaneGeometry(2, 4))
        ramp.rotation.set(-Math.PI / 2, 0, 0)
        ramp.rotateY(-0.12)
        ramp.position.set(3, 0.3, 0)
        const surface = new CityCollision(new THREE.Group().add(curb, ramp))
        const system = new CollisionSystem(PhysicsConfig, undefined, 0, surface)
        const player = new THREE.Object3D()
        player.position.set(-0.5, 1.5, 0)
        const move = (dx: number) => {
            const v = vec(dx, 0, 0)
            system.slideHorizontal(player, v, 1)
            system.groundClamp(player, v, [], 0.016, () => {})
            return player.position.y
        }
        expect(move(0.5)).toBeCloseTo(1.68)
        expect(move(1)).toBeCloseTo(1.68)
        expect(move(2)).toBeCloseTo(1.8)
        expect(move(0.5)).toBeGreaterThan(1.84)
        expect(move(-2)).toBeCloseTo(1.68)
        player.position.y = 3
        expect(surface.groundAt(player.position)).toBeUndefined()
    })
})
