import * as THREE from 'three'
import { Group, Tween, Easing } from '@tweenjs/tween.js'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { slideLinks } from './slideLinks'
type Pitch = { x: number; y: number }
export type Selection = {
    row: number
    column: number
    preferred: number
    overview: boolean
}
export const initial: Selection = {
    row: 0,
    column: 0,
    preferred: 0,
    overview: true,
}

export function navigate(
    lengths: number[],
    current: Selection,
    key: string,
    slots?: number[][],
): Selection {
    let { row, column, preferred } = current
    if (key === 'Escape') return { ...current, overview: true }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
        row += key === 'ArrowUp' ? -1 : 1
        if (!lengths[row]) return current
        column = slots
            ? slots[row].reduce(
                  (best, x, i) =>
                      Math.abs(x - preferred) <
                      Math.abs(slots[row][best] - preferred)
                          ? i
                          : best,
                  0,
              )
            : Math.min(preferred, lengths[row] - 1)
    } else {
        if (key === 'ArrowLeft' || key === 'ArrowRight')
            column += key === 'ArrowLeft' ? -1 : 1
        else if (/^[1-9]$/.test(key)) column = Number(key) - 1
        else return current
        if (column < 0 || column >= lengths[row]) return current
        preferred = slots?.[row][column] ?? column
    }
    return { row, column, preferred, overview: false }
}

// Each slide owns its local coordinates. A wrapper translates its measured center.
export function layoutSlides(rows: THREE.Object3D[][], gap = 1, pitch?: Pitch) {
    if (!rows.length || rows.some((row) => !row.length))
        throw Error('Expected nonempty slide rows')
    const root = new THREE.Group()
    const labels = new THREE.Group()
    let top = 0
    const slides = rows.map((row, rowIndex) => {
        const items = row.map((object) => {
            const group = new THREE.Group()
            group.add(object)
            const bounds = new THREE.Box3().setFromObject(group)
            if (bounds.isEmpty())
                throw Error('Slide has no measurable geometry')
            const size = bounds.getSize(new THREE.Vector3())
            const label: THREE.Sprite | undefined =
                object.userData.overviewLabel
            if (label) size.x = Math.max(size.x, label.scale.x)
            return { group, bounds, size, label, slot: object.userData.slot }
        })
        const height = Math.max(...items.map((i) => i.size.y))
        let left =
            -(
                items.reduce((sum, i) => sum + i.size.x, 0) +
                gap * (row.length - 1)
            ) / 2
        for (const { group, bounds, size, label, slot } of items) {
            group.position
                .set(
                    pitch ? slot * pitch.x : left + size.x / 2,
                    pitch ? -rowIndex * pitch.y : top - height / 2,
                    0,
                )
                .sub(bounds.getCenter(new THREE.Vector3()))
            bounds.translate(group.position)
            if (label) {
                label.position.set(left + size.x / 2, top + 0.45, 0)
                labels.add(label)
            }
            root.add(group)
            left += size.x + gap
        }
        top -= height + gap + (items.some((i) => i.label) ? 0.8 : 0)
        return items
    })
    if (pitch) {
        root.updateMatrixWorld(true)
        labels.add(slideLinks(rows, pitch))
    }
    return {
        root,
        labels,
        slides,
        overview: new THREE.Box3().setFromObject(root).expandByObject(labels),
    }
}

export function frame(bounds: THREE.Box3, camera: THREE.PerspectiveCamera) {
    const target = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    const halfHeight = Math.max(size.y, size.x / camera.aspect) * 0.6
    const distance =
        size.z / 2 +
        Math.max(
            camera.near * 2,
            halfHeight /
                Math.tan(
                    THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2),
                ),
        )
    return {
        target,
        position: target.clone().add(new THREE.Vector3(0, 0, distance)),
    }
}

export function presentSlides(
    scene: THREE.Scene,
    rows: THREE.Object3D[][],
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    tweens: Group,
    pitch?: Pitch,
) {
    const { root, labels, slides, overview } = layoutSlides(rows, 1, pitch)
    scene.add(root, labels)
    controls.enableRotate = true
    const lengths = rows.map((row) => row.length)
    const slots = pitch
        ? rows.map((row) => row.map((item) => Number(item.userData.slot)))
        : undefined
    let selection = { ...initial, preferred: slots?.[0][0] ?? 0 }
    let flight: Tween<{ t: number }> | undefined
    const status = document.createElement('output')
    status.style.cssText =
        'position:fixed;bottom:1%;left:50%;transform:translateX(-50%);background:#102238;color:white;font:14px/1.5 system-ui;padding:5px 14px;border-radius:8px;text-align:center;width:max-content;max-width:90vw;z-index:100;pointer-events:none'
    document.body.append(status)
    function focus(animate: boolean) {
        flight?.stop()
        flight?.remove()
        const { row, column, overview: all } = selection
        const item = slides[row][column]
        const { target, position } = frame(all ? overview : item.bounds, camera)
        const start = camera.position.clone(),
            from = controls.target.clone()
        canvas.style.cursor = ''
        labels.visible = all
        root.children.forEach((group) => (group.visible = true))
        // Interpolate orbit angles so returning from behind never crosses the target.
        const orbit = new THREE.Spherical().setFromVector3(start.sub(from))
        const distance = position.distanceTo(target)
        const selected = rows[row][column]
        status.textContent =
            (all
                ? pitch
                    ? 'Overview · Click a name'
                    : 'Overview · Click a diagram or title'
                : 'Row ' +
                  (row + 1) +
                  ' / ' +
                  rows.length +
                  ' · ' +
                  rows[row][column].name) +
            '   |   ← → Slide   ·   ↑ ↓ Row   ·   ' +
            (lengths[row] === 1 ? '1' : '1–' + lengths[row]) +
            ' Select   ·   Esc Overview   ·   Drag to orbit'
        if (!all && selected.userData.legend) {
            const legend = document.createElement('div')
            for (const [name, color, mark] of selected.userData.legend) {
                const entry = document.createElement('span')
                entry.style.color = color
                entry.textContent =
                    '  ' +
                    (mark === 'ring' ? '◎' : mark === 'triangle' ? '△' : '●') +
                    ' ' +
                    name +
                    '  '
                entry.style.margin = '0 6px'
                legend.append(entry)
            }
            status.append(legend)
        }
        if (!all && pitch) {
            const related = document.createElement('div')
            rows.forEach((items, r) =>
                items.forEach((other, c) => {
                    const incoming = other.userData.links?.includes(
                        selected.name,
                    )
                    if (
                        !incoming &&
                        !selected.userData.links?.includes(other.name)
                    )
                        return
                    const button = document.createElement('button')
                    button.style.cssText =
                        'pointer-events:auto;background:none;color:#81eee0;border:0;padding:4px;cursor:pointer;font:inherit'
                    button.textContent = (incoming ? '← ' : '→ ') + other.name
                    button.title = incoming
                        ? 'Incoming connection'
                        : 'Outgoing connection'
                    button.onclick = () => {
                        selection = {
                            row: r,
                            column: c,
                            preferred: other.userData.slot,
                            overview: false,
                        }
                        focus(true)
                    }
                    related.append(button)
                }),
            )
            status.append(related)
        }
        function move({ t }: { t: number }) {
            controls.target.lerpVectors(from, target, t)
            camera.position
                .setFromSphericalCoords(
                    THREE.MathUtils.lerp(orbit.radius, distance, t),
                    THREE.MathUtils.lerp(orbit.phi, Math.PI / 2, t),
                    orbit.theta * (1 - t),
                )
                .add(controls.target)
            controls.update()
            if (t === 1 && !all)
                root.children.forEach(
                    (group) => (group.visible = group === item.group),
                )
        }
        if (
            !animate ||
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        ) {
            move({ t: 1 })
            return
        }
        flight = new Tween({ t: 0 }, tweens)
            .to({ t: 1 }, 480)
            .easing(Easing.Cubic.InOut)
            .onUpdate(move)
            .start()
    }
    controls.addEventListener('start', () => {
        flight?.stop()
        flight?.remove()
    })
    const canvas = controls.domElement!
    const raycaster = new THREE.Raycaster()
    // Include the space between cells, so thin links are easy to select.
    const targets = slides.flatMap((items, row) =>
        items.map(({ bounds, label }, column) => ({
            bounds: bounds.clone().expandByScalar(0.12),
            label,
            row,
            column,
        })),
    )
    function pick(event: PointerEvent) {
        const rect = canvas.getBoundingClientRect()
        const pointer = new THREE.Vector2(
            (2 * (event.clientX - rect.left)) / rect.width - 1,
            1 - (2 * (event.clientY - rect.top)) / rect.height,
        )
        camera.updateMatrixWorld()
        labels.updateMatrixWorld()
        raycaster.setFromCamera(pointer, camera)
        let closest = Infinity
        let hit: Selection | undefined
        const point = new THREE.Vector3()
        for (const { bounds, label, row, column } of targets) {
            const boxHit = raycaster.ray.intersectBox(bounds, point)
            const titleHit = label && raycaster.intersectObject(label, false)[0]
            const distance = Math.min(
                boxHit ? point.distanceTo(raycaster.ray.origin) : Infinity,
                titleHit?.distance ?? Infinity,
            )
            if (distance < closest) {
                closest = distance
                hit = {
                    row,
                    column,
                    preferred: slots?.[row][column] ?? column,
                    overview: false,
                }
            }
        }
        return hit
    }
    let press: PointerEvent | undefined
    function moved(e: PointerEvent) {
        return (
            !press ||
            press.pointerId !== e.pointerId ||
            Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > 5
        )
    }
    canvas.addEventListener('pointerdown', (e) => {
        press =
            selection.overview &&
            e.button === 0 &&
            e.isPrimary &&
            !e.ctrlKey &&
            !e.shiftKey &&
            !e.metaKey
                ? e
                : undefined
    })
    canvas.addEventListener('pointercancel', () => {
        press = undefined
    })
    canvas.addEventListener('pointermove', (e) => {
        if (moved(e)) press = undefined
        canvas.style.cursor =
            selection.overview && !e.buttons && pick(e) ? 'pointer' : ''
    })
    canvas.addEventListener('pointerup', (e) => {
        const hit = selection.overview && !moved(e) && pick(e)
        press = undefined
        if (hit) {
            selection = hit
            focus(true)
        }
    })
    focus(false)
    return {
        resize: () => focus(false),
        keydown(e: KeyboardEvent) {
            if (
                e.altKey ||
                e.ctrlKey ||
                e.metaKey ||
                e.defaultPrevented ||
                (e.target instanceof HTMLElement &&
                    (e.target.isContentEditable ||
                        e.target.closest('input,select,textarea,button')))
            )
                return
            if (!/^(Arrow(Up|Down|Left|Right)|[1-9]|Escape)$/.test(e.key))
                return
            e.preventDefault()
            const next = navigate(lengths, selection, e.key, slots)
            if (next !== selection) {
                selection = next
                focus(true)
            }
        },
    }
}
