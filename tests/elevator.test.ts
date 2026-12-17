import { expect, it } from 'vitest'
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three'
import { CollisionManager, PhysicsConfig } from '../src/config/collisionManager'
import { addObstacle } from '../src/config/walking'
import type { ThreeJSDrawing } from '../src/threejsDrawing'
import {
    drawElevator,
    drawPerimeterWalkway,
} from '../src/drawing/reusables/drawFloor'
import { animateElevator } from '../src/drawing/reusables/drawRoom'

it.each([20, 60, 120])(
    'boards from the near edge and rides the lift at %i fps',
    (fps) => {
        const scene = new Scene()
        const lift = drawElevator(scene, new MeshBasicMaterial(), {
            floorY: 2,
            rimClear: 50,
            targetY: 90,
        })
        lift.userData.isGround = true
        const player = new PerspectiveCamera()
        player.position.set(0, 2.5, -49)
        const collision = new CollisionManager({
            player,
            targets: {
                worldMeshes: [lift],
                movingMeshes: [lift],
                staticBoxes: [],
            },
        })
        const keys = collision.keyManager
        const tick = () => {
            animateElevator(lift, player, 1 / fps)
            collision.update({ object: player }, 1 / fps)
        }
        keys.canJump = true
        keys.setKeyState('Space', true)
        keys.setKeyState('KeyW', true)
        let peak = 0
        for (let i = 0; i < fps * 2; i++) {
            tick()
            keys.setKeyState('Space', false)
            if (player.position.z <= -60) keys.setKeyState('KeyW', false)
            if (player.userData.currentPlatform === lift) break
            expect(lift.userData.state).toBe('down')
            peak = Math.max(peak, player.position.y - 2.5)
        }
        expect(peak).toBeGreaterThan(3.5)
        expect(player.userData.currentPlatform).toBe(lift)
        // Jump again while ascending, then land back on the moving deck.
        tick()
        keys.setKeyState('Space', true)
        tick()
        keys.setKeyState('Space', false)
        expect(player.userData.currentPlatform).toBeNull()
        for (let i = 0; i < fps * 2; i++) {
            tick()
            expect(player.position.y).toBeGreaterThan(lift.position.y + 0.4)
        }
        expect(player.userData.currentPlatform).toBe(lift)
        for (let i = 0; i < fps * 7; i++) {
            tick()
            expect(player.position.y).toBeCloseTo(
                lift.position.y + 0.4 + PhysicsConfig.PLAYER_SIZE,
            )
        }
        expect(lift.userData.state).toBe('up')
        keys.setKeyState('KeyD', true)
        for (let i = 0; i < fps; i++) tick()
        expect(player.position.x).toBeGreaterThan(10)
        expect(player.userData.currentPlatform).toBeNull()
        expect(lift.userData.rider).toBeNull()
    },
)

it.each(['north', 'south', 'east', 'west'] as const)(
    'can walk after landing on the %s walkway without jumping again',
    (side) => {
        const scene = new Scene()
        const decks = drawPerimeterWalkway(
            scene,
            new MeshBasicMaterial(),
            200,
            25,
            50,
        )
        const deck = decks[side]
        const targets = {
            staticBoxes: [],
            movingMeshes: [],
            worldMeshes: Object.values(decks),
        }
        const drawing = { data: targets } as unknown as ThreeJSDrawing
        for (const mesh of targets.worldMeshes)
            addObstacle(drawing, mesh, scene)

        const player = new PerspectiveCamera()
        player.position.copy(deck.position)
        player.position.y = 92
        const collision = new CollisionManager({ player, targets })
        const tick = () => collision.update({ object: player }, 1 / 60)
        for (let i = 0; i < 180; i++) tick()
        expect(player.userData.currentPlatform).toBe(deck)
        const landing = player.position.clone()
        collision.keyManager.setKeyState('KeyD', true)
        for (let i = 0; i < 15; i++) tick()
        expect(player.position.x - landing.x).toBeCloseTo(
            PhysicsConfig.SPEED / 4,
        )
        expect(player.position.y).toBeCloseTo(landing.y)
        expect(player.userData.currentPlatform).toBe(deck)
    },
)
