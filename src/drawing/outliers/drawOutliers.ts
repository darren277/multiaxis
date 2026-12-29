import * as THREE from 'three'

import { hideOverlay, showOverlay } from '../chart/chartOverlay'
import {
    arrange,
    CORE,
    outliersOf,
    RIM,
    uncrowded,
    validateOutliers,
} from './layout'

const COLORS = ['#ff9f43', '#f0e442', '#56b4e9', '#2fc79a', '#d98bc0']
const NIGHT = '#0b1423'
const CROWD = '#8ea2bd'

function escapeHtml(text: string) {
    const codes: Record<string, number> = {
        '&': 38,
        '<': 60,
        '>': 62,
        '"': 34,
        "'": 39,
    }
    return text.replace(/[&<>"']/g, (c) => `&#${codes[c]};`)
}

const shorten = (text: string, length: number) =>
    text.length > length ? text.slice(0, length - 1).trimEnd() + '…' : text

function textSprite(text: string, color: string, height: number) {
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d')!
    const font = '600 52px system-ui'
    c.font = font
    canvas.width = Math.ceil(c.measureText(text).width) + 24
    canvas.height = 72
    c.font = font
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = 10
    c.strokeStyle = NIGHT
    c.strokeText(text, 12, 38)
    c.fillStyle = color
    c.fillText(text, 12, 38)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        }),
    )
    sprite.scale.set((height * canvas.width) / canvas.height, height, 1)
    sprite.renderOrder = 5
    return sprite
}

function glow() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const c = canvas.getContext('2d')!
    const fade = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgba(255,255,255,.85)')
    fade.addColorStop(0.3, 'rgba(255,255,255,.25)')
    fade.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = fade
    c.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(canvas)
}

function drawOutliers(scene: THREE.Scene, input: any, drawing: any) {
    const data = validateOutliers(input)
    const { camera, controls, renderer } = drawing.data
    const { items, kinds, groups } = data
    const { spots, slices } = arrange(data)
    const far = outliersOf(data)
    const index = new Map(items.map((item, i) => [item.id, i]))
    const groupName = new Map(groups.map((g) => [g.id, g.label]))
    const colorOf = new Map(
        kinds.map((k, i) => [k.id, k.color ?? COLORS[i % COLORS.length]]),
    )
    const at = (i: number, y = 0) =>
        new THREE.Vector3(spots[i].x, y, spots[i].z)

    scene.background = new THREE.Color(NIGHT)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 2.6))

    // --- The ground: rings of equal loneliness, and the groups around it ---
    for (const part of [1 / 3, 2 / 3, 1]) {
        const r = CORE + (RIM - CORE) * part
        const points = Array.from({ length: 129 }, (_, k) => {
            const a = (k / 128) * Math.PI * 2
            return new THREE.Vector3(Math.cos(a) * r, -1, Math.sin(a) * r)
        })
        scene.add(
            new THREE.Line(
                new THREE.BufferGeometry().setFromPoints(points),
                new THREE.LineBasicMaterial({
                    color: '#5b7290',
                    transparent: true,
                    opacity: 0.35,
                }),
            ),
        )
    }
    const signs = [...slices]
        .sort((a, b) => b.count - a.count)
        .map(({ id, middle }) => {
            const label = textSprite(
                shorten(groupName.get(id) ?? 'No group', 28),
                '#a9bdd6',
                2.3,
            )
            // Names stand outside the rim, and grow away from it.
            const side = Math.cos(middle)
            label.position.set(
                side * (RIM + 3) + (side * label.scale.x) / 2,
                0,
                Math.sin(middle) * (RIM + 4),
            )
            scene.add(label)
            return label
        })

    // --- The crowd ---
    const crowd = items.flatMap((item, i) => (item.kind == null ? [i] : []))
    const dots = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.3, 10, 8),
        new THREE.MeshLambertMaterial(),
        Math.max(1, crowd.length),
    )
    dots.count = crowd.length
    const place = new THREE.Matrix4()
    crowd.forEach((i, k) => {
        dots.setMatrixAt(k, place.setPosition(at(i)))
        dots.setColorAt(k, new THREE.Color(CROWD))
    })
    scene.add(dots)

    // --- The outliers: lanterns ---
    const shine = glow()
    const ball = new THREE.SphereGeometry(0.8, 18, 14)
    const lanterns = far.map((i) => {
        const color = colorOf.get(items[i].kind!)!
        const mesh = new THREE.Mesh(
            ball,
            new THREE.MeshBasicMaterial({ color, transparent: true }),
        )
        const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
                map: shine,
                color,
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            }),
        )
        halo.scale.setScalar(5)
        halo.raycast = () => {}
        const name = textSprite(shorten(items[i].label, 34), '#ffffff', 1.9)
        name.position.y = 2.1
        name.raycast = () => {}
        mesh.add(halo, name)
        mesh.position.copy(at(i, 0.4))
        mesh.userData = { i, halo, name }
        scene.add(mesh)
        return mesh
    })
    const ties = new THREE.Group()
    scene.add(ties)

    // --- State ---
    let kind: string | undefined
    let selected: number | undefined
    const shown = (i: number) => kind === undefined || items[i].kind === kind
    function paint() {
        for (const mesh of lanterns) {
            const { i, halo } = mesh.userData
            const bright = selected === undefined ? shown(i) : i === selected
            ;(mesh.material as THREE.MeshBasicMaterial).opacity = bright
                ? 1
                : shown(i)
                  ? 0.55
                  : 0.12
            halo.visible = bright
            mesh.scale.setScalar(i === selected ? 1.4 : 1)
        }
        tidy()
    }
    const seen = new THREE.Vector3()
    // Names that would cover a lonelier one are left out until you zoom in.
    function tidy() {
        camera.updateMatrixWorld()
        const width = renderer.domElement.clientWidth || 1
        const height = renderer.domElement.clientHeight || 1
        // With a selection, only it and its relatives are named.
        const wanted = lanterns.filter(({ userData: { i } }) =>
            selected === undefined ? shown(i) : i === selected,
        )
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        const box = (name: THREE.Sprite, from: THREE.Vector3, up: number) => {
            seen.copy(from)
            seen.y += up
            const scale = height / 2 / half / camera.position.distanceTo(seen)
            seen.project(camera)
            return {
                x: (seen.x * width) / 2,
                y: (seen.y * height) / 2,
                width: name.scale.x * scale,
                height: name.scale.y * scale,
            }
        }
        const free = uncrowded(
            wanted.map((m) => box(m.userData.name, m.position, 2.1)),
        )
        const clear = uncrowded(signs.map((s) => box(s, s.position, 0)))
        signs.forEach((sign, k) => (sign.visible = clear[k]))
        for (const mesh of lanterns) mesh.userData.name.visible = false
        wanted.forEach((mesh, k) => (mesh.userData.name.visible = free[k]))
    }
    function tie() {
        ties.traverse((o: any) => {
            o.geometry?.dispose()
            o.material?.map?.dispose()
            o.material?.dispose()
        })
        ties.clear()
        if (selected === undefined) return
        const from = at(selected, 0.4)
        for (const { item } of items[selected].relatives ?? []) {
            const i = index.get(item)!
            const to = at(i, 0.4)
            const bend = from.clone().lerp(to, 0.5)
            bend.y += 2 + from.distanceTo(to) * 0.15
            ties.add(
                new THREE.Mesh(
                    new THREE.TubeGeometry(
                        new THREE.QuadraticBezierCurve3(from, bend, to),
                        24,
                        0.12,
                        6,
                    ),
                    new THREE.MeshBasicMaterial({
                        color: '#dbe5f1',
                        transparent: true,
                        opacity: 0.7,
                    }),
                ),
            )
            const name = textSprite(shorten(items[i].label, 34), '#dbe5f1', 1.7)
            name.position.copy(to).setY(2.2)
            ties.add(name)
        }
    }

    // --- Details ---
    const paragraph = (text?: string | null) =>
        text ? `<p style="margin:6px 0">${escapeHtml(text)}</p>` : ''
    const heading = (text: string) =>
        `<p style="margin:10px 0 2px;color:#a9bdd6">${escapeHtml(text)}</p>`
    const list = (rows: string[]) =>
        `<ul style="padding-left:18px;margin:2px 0">${rows.map((r) => `<li>${r}</li>`).join('')}</ul>`
    function details(i: number) {
        const item = items[i]
        const its = kinds.find((k) => k.id === item.kind)
        const relatives = (item.relatives ?? []).map(
            (r) =>
                `<button type="button" data-outlier="${index.get(r.item)}" style="padding:0;border:0;background:none;color:#9fd0ff;font:inherit;text-align:left;cursor:pointer">${escapeHtml(items[index.get(r.item)!].label)}</button>`,
        )
        const company = (item.company ?? []).map(
            (c) =>
                escapeHtml(c.label) +
                (c.place
                    ? ` <span style="color:#a9bdd6">${escapeHtml(c.place)}</span>`
                    : ''),
        )
        showOverlay(
            `<h3 style="margin:0 0 6px">${escapeHtml(item.label)}</h3>` +
                paragraph(
                    [groupName.get(item.group ?? ''), item.year]
                        .filter((v) => v != null)
                        .join(' · '),
                ) +
                (its
                    ? `<p style="margin:6px 0"><strong style="color:${escapeHtml(colorOf.get(its.id)!)}">${escapeHtml(its.label)}.</strong> ${escapeHtml(its.note ?? '')}</p>`
                    : '') +
                (item.text
                    ? `<blockquote style="margin:8px 0;padding-left:10px;border-left:3px solid #3d5f8a">${escapeHtml(item.text)}</blockquote>`
                    : '') +
                (company.length
                    ? heading('Similar, elsewhere') + list(company)
                    : '') +
                (relatives.length
                    ? heading('The closest here') + list(relatives)
                    : ''),
        )
    }
    function select(i?: number) {
        selected = i
        if (i !== undefined && items[i].kind != null && !shown(i))
            kind = undefined
        tie()
        paint()
        fill()
        if (i === undefined) hideOverlay()
        else details(i)
    }
    document.addEventListener('click', (e) => {
        const button = (e.target as Element).closest?.(
            '#info-overlay [data-outlier]',
        ) as HTMLElement | null
        if (button) select(Number(button.dataset.outlier))
    })

    // --- Controls ---
    const bar = document.createElement('div')
    bar.id = 'outliers-controls'
    bar.style.cssText =
        'position:fixed;left:12px;top:76px;z-index:10000;width:270px;max-height:calc(100vh - 100px);display:flex;flex-direction:column;box-sizing:border-box;padding:10px 12px;border-radius:6px;background:rgba(16,24,38,.88);color:#fff;font:13px/1.5 system-ui'
    for (const type of ['keydown', 'keyup', 'pointerdown', 'wheel'])
        bar.addEventListener(type, (e) => e.stopPropagation())
    const title = document.createElement('div')
    title.textContent = `${data.title ?? 'Outliers'} · ${far.length} of ${items.length}`
    const hint = document.createElement('div')
    hint.style.color = '#a9bdd6'
    hint.textContent = 'The further out, the less like the rest.'
    const filters = document.createElement('div')
    filters.style.margin = '6px 0'
    const rows = document.createElement('div')
    rows.id = 'outliers-list'
    rows.style.cssText = 'overflow:auto;min-height:0'
    bar.append(title, hint, filters, rows)
    const button = (parent: HTMLElement, act: () => void) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.style.cssText =
            'display:block;width:100%;margin:2px 0;padding:3px 8px;border:0;border-radius:4px;color:#fff;font:inherit;text-align:left;cursor:pointer;overflow-wrap:anywhere'
        b.addEventListener('click', act)
        parent.append(b)
        return b
    }
    const choices = kinds.map((k) => {
        const b = button(filters, () => {
            kind = kind === k.id ? undefined : k.id
            select(undefined)
        })
        const dot = document.createElement('span')
        dot.style.cssText =
            'display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px'
        dot.style.backgroundColor = colorOf.get(k.id)!
        const count = far.filter((i) => items[i].kind === k.id).length
        b.append(dot, `${k.label} · ${count}`)
        b.title = k.note ?? ''
        b.disabled = !count
        if (!count) b.style.opacity = '0.45'
        return { id: k.id, b }
    })
    const entries = far.map((i) => {
        const b = button(rows, () => select(i === selected ? undefined : i))
        b.textContent = items[i].label
        b.style.borderLeft = `3px solid ${colorOf.get(items[i].kind!)}`
        return { i, b }
    })
    function fill() {
        for (const { id, b } of choices) {
            b.style.background = id === kind ? '#3d5f8a' : '#24344c'
            b.setAttribute('aria-pressed', String(id === kind))
        }
        for (const { i, b } of entries) {
            b.style.display = shown(i) ? 'block' : 'none'
            b.style.background = i === selected ? '#3d5f8a' : 'transparent'
            if (i === selected) b.scrollIntoView({ block: 'nearest' })
        }
    }
    document.body.append(bar)

    // --- Pointer ---
    const canvas = renderer.domElement as HTMLCanvasElement
    const tooltip = document.createElement('div')
    tooltip.style.cssText =
        'position:fixed;display:none;z-index:10001;max-width:340px;padding:4px 8px;border-radius:4px;background:#172134;color:#fff;font:13px system-ui;pointer-events:none'
    document.body.append(tooltip)
    const ray = new THREE.Raycaster()
    function pick(e: PointerEvent): number | undefined {
        const rect = canvas.getBoundingClientRect()
        ray.setFromCamera(
            new THREE.Vector2(
                ((e.clientX - rect.left) / rect.width) * 2 - 1,
                -((e.clientY - rect.top) / rect.height) * 2 + 1,
            ),
            camera,
        )
        const hit = ray.intersectObjects([...lanterns, dots], false)[0]
        if (!hit) return undefined
        return hit.object === dots
            ? crowd[hit.instanceId!]
            : hit.object.userData.i
    }
    let press: { x: number; y: number } | undefined
    canvas.addEventListener('pointerdown', (e) => {
        press = { x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', (e) => {
        const i = e.buttons ? undefined : pick(e)
        canvas.style.cursor = i === undefined ? '' : 'pointer'
        tooltip.style.display = i === undefined ? 'none' : 'block'
        if (i === undefined) return
        tooltip.textContent = [
            items[i].label,
            groupName.get(items[i].group ?? ''),
            items[i].year,
        ]
            .filter((v) => v != null)
            .join(' · ')
        tooltip.style.left =
            Math.min(e.clientX + 14, window.innerWidth - 350) + 'px'
        tooltip.style.top = e.clientY + 14 + 'px'
    })
    canvas.addEventListener('pointerleave', () => {
        tooltip.style.display = 'none'
    })
    canvas.addEventListener('pointerup', (e) => {
        const still =
            press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5
        press = undefined
        if (still) select(pick(e))
    })

    camera.fov = 35
    camera.far = 2000
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(
        (RIM + 3) / half,
        (RIM + 24) / half / camera.aspect,
    )
    camera.position.set(0, distance * 0.88, 4 + distance * 0.47)
    // Moves the picture to the right, since the list covers the left.
    const { clientWidth: w, clientHeight: h } = renderer.domElement
    if (w && h) camera.setViewOffset(w, h, -w * 0.07, 0, w, h)
    camera.updateProjectionMatrix()
    controls?.target?.set(0, 0, 4)
    controls?.update?.()
    controls?.addEventListener?.('change', tidy)
    paint()
    fill()
}

const outliersDrawing = {
    sceneElements: [],
    drawFuncs: [
        { func: drawOutliers, dataSrc: 'python_outliers', dataType: 'json' },
    ],
    eventListeners: null,
    animationCallback: () => {},
    data: {},
    sceneConfig: {
        startPosition: { x: 0, y: 130, z: 80 },
        clippingPlane: 2000,
    },
}

export { outliersDrawing }
