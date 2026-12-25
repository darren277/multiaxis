import { Camera, MathUtils, Vector3 } from 'three'
import published from './navigation.json'
import { PhysicsConfig } from '../config/collisionManager'

export const storageKey = 'multiaxis.navigation.v1'
export const scenes = ['town', 'farm', 'complex', 'city']

export interface Pose {
    x: number
    y: number
    z: number
    yaw: number
    pitch: number
}

export interface Marker extends Pose {
    id: string
    name: string
    scene: string
    radius: number
    destination: string | null
}

const round = (n: number) => Math.round(n * 10000) / 10000

// Positions are world-space foot points. Heading zero looks down -Z,
// positive yaw turns left, positive pitch looks up (Three.js YXZ).
export function capture(camera: Camera, floor?: Vector3): Pose {
    const p = floor ?? camera.getWorldPosition(new Vector3())
    const d = camera.getWorldDirection(new Vector3())
    return {
        x: round(p.x),
        y: round(floor ? p.y : p.y - PhysicsConfig.PLAYER_SIZE),
        z: round(p.z),
        yaw: round(MathUtils.radToDeg(Math.atan2(-d.x, -d.z))),
        pitch: floor
            ? 0
            : round(MathUtils.radToDeg(Math.asin(MathUtils.clamp(d.y, -1, 1)))),
    }
}

export function restore(camera: Camera, pose: Pose) {
    const world = new Vector3(
        pose.x,
        pose.y + PhysicsConfig.PLAYER_SIZE,
        pose.z,
    )
    camera.position.copy(camera.parent?.worldToLocal(world) ?? world)
    camera.rotation.set(
        MathUtils.degToRad(pose.pitch),
        MathUtils.degToRad(pose.yaw),
        0,
        'YXZ',
    )
    if (camera.parent)
        camera.quaternion.premultiply(
            camera.parent
                .getWorldQuaternion(camera.quaternion.clone())
                .invert(),
        )
    camera.updateMatrixWorld()
}

export function removeMarker(markers: Marker[], id: string) {
    return markers
        .filter((m) => m.id !== id)
        .map((m) => (m.destination === id ? { ...m, destination: null } : m))
}

export function publishedMarkers(): Marker[] {
    // Parse a fresh copy so the editor can safely modify its draft.
    return parseMarkers(JSON.stringify(published))
}

export function loadMarkers(): Marker[] {
    const saved = localStorage.getItem(storageKey)
    return saved === null ? publishedMarkers() : parseMarkers(saved)
}

export function walkingUrl(marker: Marker) {
    const params = new URLSearchParams({
        controls: 'walking',
        arrival: marker.id,
    })
    return './' + marker.scene + '?' + params
}

export function serialize(markers: Marker[]) {
    return JSON.stringify({ version: 1, markers }, null, 2)
}

export function parseMarkers(json: string): Marker[] {
    const data = JSON.parse(json)
    if (data?.version !== 1 || !Array.isArray(data.markers))
        throw new Error('Expected a version 1 marker file.')
    const ids = new Set<string>()
    for (const m of data.markers) {
        if (
            !m ||
            typeof m.id !== 'string' ||
            !m.id ||
            ids.has(m.id) ||
            typeof m.name !== 'string' ||
            !m.name.trim() ||
            !scenes.includes(m.scene) ||
            ![m.x, m.y, m.z, m.yaw, m.pitch, m.radius].every(Number.isFinite) ||
            Math.abs(m.pitch) > 90 ||
            m.radius <= 0
        )
            throw new Error('Invalid or duplicate marker.')
        ids.add(m.id)
    }
    for (const m of data.markers) {
        if (
            m.destination !== null &&
            (!ids.has(m.destination) || m.destination === m.id)
        )
            throw new Error('Invalid destination.')
    }
    return data.markers
}
