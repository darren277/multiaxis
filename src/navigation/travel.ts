import { Vector3 } from 'three'
import type { ThreeJSDrawing } from '../types'
import { PhysicsConfig } from '../config/collisionManager'
import {
    loadMarkers,
    publishedMarkers,
    restore,
    scenes,
    storageKey,
    walkingUrl,
    type Marker,
} from './markers'

interface Link {
    source: Marker
    target: Marker
}

export function linksFor(scene: string, markers: Marker[]): Link[] {
    const byId = new Map(markers.map((m) => [m.id, m]))
    const links: Link[] = []
    for (const source of markers) {
        if (source.scene !== scene || !source.destination) continue
        const target = byId.get(source.destination)
        if (target) links.push({ source, target })
    }
    return links
}

// The editor draws a horizontal ring. Allow for curbs without reaching
// the floor above or below, even when the activation radius is large.
export function nearestLink(links: Link[], feet: Vector3) {
    let best: Link | undefined
    let distance = Infinity
    for (const link of links) {
        const m = link.source
        const dy = feet.y - m.y
        if (Math.abs(dy) > 0.6) continue
        const horizontal = (feet.x - m.x) ** 2 + (feet.z - m.z) ** 2
        const squared = horizontal + dy * dy
        if (horizontal <= m.radius * m.radius && squared < distance) {
            best = link
            distance = squared
        }
    }
    return best
}

export function mountTravel(
    name: string,
    drawing: ThreeJSDrawing,
    arrival?: string,
) {
    if (!scenes.includes(name)) return
    const { camera, collision, renderer } = drawing.data
    const canvas: HTMLCanvasElement = renderer.domElement
    const prompt = document.createElement('button')
    prompt.type = 'button'
    prompt.hidden = true
    prompt.setAttribute('aria-keyshortcuts', 'E')
    prompt.style.cssText =
        'position:absolute;z-index:15;bottom:82px;left:50%;transform:translateX(-50%);max-width:90%;width:max-content;overflow-wrap:anywhere;background:#101e30f5;color:white;border:1px solid #77e5cf;border-radius:10px;padding:10px 16px;font:600 15px/1.4 system-ui;cursor:pointer;box-shadow:0 3px 14px #0005'
    const notice = document.createElement('div')
    notice.setAttribute('role', 'status')
    notice.hidden = true
    notice.style.cssText =
        'position:absolute;z-index:14;top:16px;left:50%;transform:translateX(-50%);max-width:60%;background:#101e30ed;color:white;border-radius:8px;padding:8px 14px;font:14px/1.4 system-ui;pointer-events:none;overflow-wrap:anywhere'
    canvas.parentElement!.append(prompt, notice)
    let timer: number
    function announce(text: string) {
        clearTimeout(timer)
        notice.textContent = text
        notice.hidden = false
        timer = window.setTimeout(() => (notice.hidden = true), 3200)
    }
    function readMap() {
        try {
            return loadMarkers()
        } catch {
            return publishedMarkers()
        }
    }
    const markers = readMap()
    let links = linksFor(name, markers)
    let current: Link | undefined
    let leaving = false
    const feet = new Vector3()
    function nearby() {
        if (leaving || drawing.data.credits?.open || !links.length) return
        camera.getWorldPosition(feet)
        feet.y -= PhysicsConfig.PLAYER_SIZE
        return nearestLink(links, feet)
    }
    function update() {
        const link = nearby()
        if (current === link) return
        current = link
        prompt.hidden = !link
        if (link) {
            const { scene, name } = link.target
            prompt.textContent =
                'E · Travel to ' +
                scene[0].toUpperCase() +
                scene.slice(1) +
                ' — ' +
                name
        }
    }
    function arrive(point: Marker) {
        collision.resetMotion()
        restore(camera, point)
        announce('Arrived at ' + point.name)
        update()
    }
    if (arrival) {
        const point = markers.find((m) => m.id === arrival && m.scene === name)
        if (point) arrive(point)
        else
            announce(
                'Arrival marker unavailable. Starting at the default location.',
            )
    }

    function activate() {
        // Recheck the range in case movement or a map edit changed the prompt.
        if (!current || nearby() !== current) return
        const target = current.target
        const url = walkingUrl(target)
        if (target.scene === name) {
            history.replaceState(history.state, '', url)
            arrive(target)
        } else {
            leaving = true
            update()
            announce('Travelling to ' + target.name + '…')
            location.assign(url)
        }
    }
    prompt.addEventListener('click', (event) => {
        event.stopPropagation()
        prompt.blur()
        activate()
    })
    document.addEventListener('keydown', (event) => {
        if (
            event.code !== 'KeyE' ||
            event.repeat ||
            event.ctrlKey ||
            event.altKey ||
            event.metaKey ||
            !current
        )
            return
        if (
            event.target !== document.body &&
            event.target !== canvas &&
            event.target !== prompt
        )
            return
        event.preventDefault()
        activate()
    })
    function refresh() {
        links = linksFor(name, readMap())
        update()
    }
    window.addEventListener('storage', (event) => {
        if (event.key === storageKey || event.key === null) refresh()
    })
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            leaving = false
            notice.hidden = true
            refresh()
        }
    })
    update()
    return update
}
