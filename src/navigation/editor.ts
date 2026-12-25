import { Vector3 } from 'three'
import type { ThreeJSDrawing } from '../types'
import {
    capture,
    restore,
    scenes,
    parseMarkers,
    loadMarkers,
    walkingUrl,
    removeMarker,
    serialize,
    storageKey,
    type Marker,
    type Pose,
} from './markers'
import { createPanel } from './panel'
import { markerView } from './view'

export function mountNavigationEditor(name: string, drawing: ThreeJSDrawing) {
    if (!scenes.includes(name)) return
    const { scene, camera, controls, renderer } = drawing.data
    const canvas: HTMLCanvasElement = renderer.domElement
    const walking = typeof controls?.lock === 'function'
    const panel = createPanel(canvas, walking)
    const view = markerView(scene, camera, canvas)
    const el = <T extends HTMLElement = HTMLElement>(selector: string) =>
        panel.querySelector<T>(selector)!
    const input = (key: string) => el<HTMLInputElement>('#' + key)
    const status = el('output')
    const details = el<HTMLDetailsElement>('details')
    const list = el<HTMLSelectElement>('#markers')
    const destination = el<HTMLSelectElement>('#destination')
    const sceneSelect = el<HTMLSelectElement>('#scene')
    // Remember the current pin through Orbit/Walking reloads, independently per tab.
    const selectionKey = storageKey + '.' + name
    let markers: Marker[] = []
    let selected: Marker | undefined
    let placing: 'create' | 'move' | null = null
    let storageBlocked = false
    const fields = ['x', 'y', 'z', 'yaw', 'pitch', 'radius'] as const

    function local() {
        return markers.filter((m) => m.scene === name)
    }
    function refresh() {
        const points = local()
        el('#count').textContent =
            points.length +
            (points.length === 1 ? ' marker' : ' markers') +
            (controls?.isLocked ? ' · P' : '')
        view.render(points, selected)
    }
    function save() {
        refresh()
        try {
            if (storageBlocked) throw new Error()
            localStorage.setItem(storageKey, serialize(markers))
            status.textContent = 'Saved in this browser only'
        } catch {
            status.textContent =
                'Could not save locally. Export JSON before leaving.'
        }
    }
    function place(mode: typeof placing) {
        placing = mode
        for (const id of ['create', 'move'])
            el('#' + id).setAttribute('aria-pressed', String(mode === id))
        if (!walking) {
            el('#create').textContent =
                mode === 'create' ? 'Cancel placement' : 'Place marker'
            el('#move').textContent = mode === 'move' ? 'Cancel' : 'Move'
            el('#help').textContent = mode
                ? 'Click a walkable surface or press Esc to cancel.'
                : 'Drag to orbit. Select a pin or choose a marker below.'
        }
    }
    function select(m?: Marker) {
        selected = m
        try {
            if (m) sessionStorage.setItem(selectionKey, m.id)
            else sessionStorage.removeItem(selectionKey)
        } catch {
            // Session storage is optional, even when local saving is unavailable.
        }
        place(null)
        refresh()
        el('fieldset').hidden = !m
        if (!m) return
        el<HTMLAnchorElement>('#test-walk').href = walkingUrl(m)
        list.replaceChildren(...local().map((p) => new Option(p.name, p.id)))
        list.value = m.id
        input('name').value = m.name
        for (const key of fields) input(key).value = String(m[key])
        destination.replaceChildren(
            new Option('No link', ''),
            ...markers
                .filter((p) => p !== m)
                .map((p) => new Option(p.scene + ' / ' + p.name, p.id)),
        )
        destination.value = m.destination ?? ''
    }
    function record(pose: Pose, replace = false) {
        if (replace && selected) Object.assign(selected, pose)
        else {
            let i = local().length + 1
            while (local().some((m) => m.name === 'Marker ' + i)) i++
            selected = {
                ...pose,
                scene: name,
                name: 'Marker ' + i,
                id: crypto.randomUUID(),
                destination: null,
                radius: 1,
            }
            markers.push(selected)
        }
        select(selected)
        save()
    }

    function load() {
        try {
            markers = loadMarkers()
            storageBlocked = false
            const id = sessionStorage.getItem(selectionKey)
            select(local().find((m) => m.id === id) ?? local()[0])
        } catch {
            storageBlocked = true
            status.textContent =
                'Could not read local markers. Export new work before leaving.'
        }
    }
    load()
    window.addEventListener('storage', (event) => {
        if (event.key === storageKey && event.storageArea === localStorage)
            load()
    })
    list.onchange = () => select(markers.find((m) => m.id === list.value))
    destination.onchange = () => {
        if (!selected) return
        selected.destination = destination.value || null
        save()
    }
    input('name').oninput = () => {
        const value = input('name').value.trim()
        if (!selected || !value) return
        selected.name = value
        list.selectedOptions[0].text = value
        save()
    }
    input('name').onblur = () => {
        if (selected) input('name').value = selected.name
    }
    for (const key of fields) {
        const field = input(key)
        field.oninput = () => {
            const n = field.valueAsNumber
            if (
                !selected ||
                !Number.isFinite(n) ||
                (key === 'pitch' && Math.abs(n) > 90) ||
                (key === 'radius' && n <= 0)
            )
                return
            selected[key] = n
            save()
        }
        field.onblur = () => {
            if (selected) field.value = String(selected[key])
        }
    }
    el('#remove').onclick = () => {
        if (
            !selected ||
            !confirm('Delete ' + selected.name + ' and any links to it?')
        )
            return
        markers = removeMarker(markers, selected.id)
        select(local()[0])
        save()
    }
    el('#preview').onclick = () => {
        if (!selected) return
        if (walking) {
            drawing.data.keyboardWalking = false
            drawing.data.collision?.resetMotion()
            restore(camera, selected)
        } else {
            controls.target.set(selected.x, selected.y, selected.z)
            camera.position.copy(controls.target).add(new Vector3(4, 6, 6))
            controls.update()
        }
        el('#preview').blur()
    }

    if (walking) {
        el('#create').onclick = () => record(capture(camera))
        el('#move').onclick = () => record(capture(camera), true)
        document.addEventListener('keydown', (e) => {
            if (
                e.code === 'KeyP' &&
                !e.repeat &&
                !e.ctrlKey &&
                !e.altKey &&
                !e.metaKey &&
                (controls.isLocked ||
                    e.target === document.body ||
                    e.target === canvas)
            )
                record(capture(camera))
        })
        controls.addEventListener('lock', () => {
            details.open = false
            refresh()
        })
        controls.addEventListener('unlock', () => {
            details.open = true
            refresh()
        })
    } else {
        el('#create').onclick = () =>
            place(placing === 'create' ? null : 'create')
        el('#move').onclick = () => place(placing === 'move' ? null : 'move')
        document.addEventListener(
            'keydown',
            (e) => {
                if (e.key === 'Escape') place(null)
            },
            true,
        )
        let start: PointerEvent | undefined
        canvas.addEventListener('pointerdown', (e) => {
            start = e
        })
        canvas.addEventListener('click', (e) => {
            if (
                !start ||
                Math.hypot(
                    e.clientX - start.clientX,
                    e.clientY - start.clientY,
                ) > 4
            )
                return
            const hit = view.pick(e, !!placing)
            if (!placing) {
                if (hit?.id) {
                    e.stopPropagation()
                    select(markers.find((m) => m.id === hit.id))
                }
                return
            }
            e.stopPropagation()
            if (!hit?.walkable) {
                el('#help').textContent =
                    'Choose a flatter surface, such as a floor or sidewalk.'
                return
            }
            record(capture(camera, hit.point), placing === 'move')
        })
    }

    sceneSelect.replaceChildren(...scenes.map((s) => new Option(s, s)))
    sceneSelect.value = name
    sceneSelect.onchange = () => {
        location.assign(
            './' +
                sceneSelect.value +
                '?nav=edit&controls=' +
                (walking ? 'walking' : 'orbit'),
        )
    }
    el('#mode').onclick = () => {
        const url = new URL(location.href)
        url.searchParams.set('controls', walking ? 'orbit' : 'walking')
        location.assign(url)
    }
    el('#exit').onclick = () => {
        const url = new URL(location.href)
        url.searchParams.delete('nav')
        location.assign(url)
    }
    el('#export').onclick = () => {
        const a = document.createElement('a')
        a.download = 'navigation.json'
        a.href = URL.createObjectURL(
            new Blob([serialize(markers)], { type: 'application/json' }),
        )
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }
    el('#import').onclick = () => input('file').click()
    input('file').onchange = async () => {
        const file = input('file').files?.[0]
        input('file').value = ''
        if (!file) return
        try {
            const next = parseMarkers(await file.text())
            if (
                (markers.length || storageBlocked) &&
                !confirm(
                    'Replace all scenes’ markers with these ' +
                        next.length +
                        ' markers?',
                )
            )
                return
            markers = next
            storageBlocked = false
            select(local()[0])
            save()
        } catch {
            status.textContent =
                'Invalid marker file. Your markers are unchanged.'
        }
    }
}
