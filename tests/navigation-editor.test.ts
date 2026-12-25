import { linksFor, nearestLink } from '../src/navigation/travel'
import { describe, expect, it } from 'vitest'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import {
    capture,
    walkingUrl,
    publishedMarkers,
    loadMarkers,
    storageKey,
    restore,
    serialize,
    parseMarkers,
    removeMarker,
    type Marker,
} from '../src/navigation/markers'
import { CollisionManager } from '../src/config/collisionManager'
import { parseQueryParams } from '../src/config/utils'

const town: Marker = {
    name: 'North gate',
    id: 'a',
    scene: 'town',
    x: 0,
    y: 0,
    z: 1,
    yaw: 0,
    pitch: 0,
    radius: 1,
    destination: 'b',
}
const farm: Marker = {
    ...town,
    scene: 'farm',
    id: 'b',
    name: 'Road',
    destination: null,
}

describe('Navigation editor', () => {
    it('keeps authoring and legacy navigation separate', () => {
        expect(parseQueryParams('?nav=edit&controls=walking')).toEqual({
            nav: 'edit',
            controls: 'walking',
        })
        expect(parseQueryParams('?nav=true').nav).toBe(true)
        expect(parseQueryParams('?nav=false').nav).toBe(false)
    })
    it('records foot height and recovers a tilted view in world space', () => {
        const camera = new PerspectiveCamera()
        camera.position.set(-20, 1.8815, 3)
        camera.rotation.set(0.41, -1.03, 0, 'YXZ')
        const pose = capture(camera)
        expect(pose.y).toBe(0.3815)
        const parent = new Group()
        parent.position.x = 8
        parent.rotation.y = 0.6
        const preview = new PerspectiveCamera()
        parent.add(preview)
        restore(preview, pose)
        expect(
            preview.getWorldPosition(new Vector3()).distanceTo(camera.position),
        ).toBeLessThan(0.0001)
        expect(
            preview
                .getWorldDirection(new Vector3())
                .distanceTo(camera.getWorldDirection(new Vector3())),
        ).toBeLessThan(0.00001)
    })
    it('uses the clicked elevation and horizontal heading in Orbit', () => {
        const camera = new PerspectiveCamera()
        camera.lookAt(5, -2, 0)
        expect(capture(camera, new Vector3(3, 4, 5))).toEqual({
            x: 3,
            y: 4,
            z: 5,
            yaw: -90,
            pitch: 0,
        })
    })
    it('detaches the player from the lift and cancels momentum on preview', () => {
        const player = new PerspectiveCamera()
        const manager = new CollisionManager({
            player,
            groundY: 0,
            targets: { staticBoxes: [], movingMeshes: [], worldMeshes: [] },
        })
        const controls = { object: player }
        manager.keyManager.canJump = true
        manager.keyManager.setKeyState('Space', true)
        manager.update(controls, 0.01)
        manager.keyManager.setKeyState('Space', false)
        const lift = new Group()
        lift.userData.rider = player
        player.userData.currentPlatform = lift
        manager.resetMotion()
        restore(player, town)
        manager.update(controls, 0.01)
        expect(lift.userData.rider).toBeNull()
        expect(player.position.y).toBeCloseTo(1.5)
    })
    it('round-trips links by ID and clears incoming links on deletion', () => {
        expect(parseMarkers(serialize([town, farm]))).toEqual([town, farm])
        expect(removeMarker([town, farm], 'b')).toEqual([
            { ...town, destination: null },
        ])
    })
    it('rejects broken links, invalid geometry and duplicate IDs', () => {
        for (const points of [
            [town],
            [farm, farm],
            [{ ...farm, pitch: 110 }],
            [{ ...farm, x: NaN }],
            [{ ...farm, radius: 0 }],
        ]) {
            expect(() => parseMarkers(serialize(points))).toThrow()
        }
    })
})

describe('Walking connections', () => {
    it('only offers outbound routes in the current scene', () => {
        expect(linksFor('farm', [town, farm])).toEqual([])
        expect(linksFor('town', [town])).toEqual([])
        expect(linksFor('town', [town, farm])).toEqual([
            { source: town, target: farm },
        ])
    })
    it('respects the horizontal boundary and vertical separation', () => {
        const links = linksFor('town', [town, farm])
        expect(nearestLink(links, new Vector3(1, 0.3, 1))?.target).toBe(farm)
        expect(nearestLink(links, new Vector3(1.01, 0, 1))).toBeUndefined()
        expect(nearestLink(links, new Vector3(0, 3, 1))).toBeUndefined()
    })
    it('chooses the closest source in overlapping rings', () => {
        const near = { ...town, id: 'other', x: 0.7 }
        const links = linksFor('town', [town, near, farm])
        expect(nearestLink(links, new Vector3(0.65, 0, 1))?.source).toBe(near)
    })
    it('round-trips a marker ID without adding extra query parameters', () => {
        const marker = { ...farm, id: 'gate #2&nav=edit' }
        const url = new URL(
            walkingUrl(marker),
            'https://example.org/threejs/town',
        )
        expect(url.pathname).toBe('/threejs/farm')
        expect(parseQueryParams(url.search)).toEqual({
            controls: 'walking',
            arrival: marker.id,
        })
    })
    it('uses bundled routes until a local draft is saved', () => {
        expect(loadMarkers()).toEqual(publishedMarkers())
        localStorage.setItem(storageKey, serialize([town, farm]))
        try {
            expect(loadMarkers()).toEqual([town, farm])
        } finally {
            localStorage.removeItem(storageKey)
        }
    })
})
