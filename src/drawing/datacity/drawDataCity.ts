import * as THREE from 'three'

import { hideOverlay, showOverlay } from '../chart/chartOverlay'
import { uncrowded } from '../outliers/layout'
import { PhysicsConfig } from '../../config/collisionManager'
import { instantiateCollision } from '../../config/instantiateCollision'
import {
    enableWalking,
    updateOutdoorWalking,
} from '../../config/walkingControls'
import {
    amountAt,
    AVENUE,
    FLOOR,
    heightOf,
    litAt,
    noise,
    planCity,
    shapeOf,
    validateCity,
    walk,
} from './layout'
import type { Rect } from './layout'

const COLORS = [
    '#56b4e9',
    '#e69f00',
    '#2fc79a',
    '#f0e442',
    '#d98bc0',
    '#ff7a45',
    '#9d9bff',
    '#b5d334',
]
const HAZE = '#4a4766'
const SECONDS = 1.1 // per year when playing
const NEAR = 75 // signs are readable within this distance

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

function lettering(text: string, color: string, back?: string) {
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d')!
    const font = '600 52px system-ui'
    c.font = font
    canvas.width = Math.min(1024, Math.ceil(c.measureText(text).width) + 40)
    canvas.height = 76
    c.font = font
    c.textBaseline = 'middle'
    if (back) {
        c.fillStyle = back
        c.fillRect(0, 0, canvas.width, canvas.height)
    } else {
        c.lineJoin = 'round'
        c.lineWidth = 10
        c.strokeStyle = '#141627'
        c.strokeText(text, 20, 40, canvas.width - 40)
    }
    c.fillStyle = color
    c.fillText(text, 20, 40, canvas.width - 40)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    return { map, aspect: canvas.width / canvas.height }
}

function nameTag(text: string, color: string, height: number) {
    const { map, aspect } = lettering(text, color)
    const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            fog: false,
        }),
    )
    sprite.scale.set(height * aspect, height, 1)
    sprite.renderOrder = 5
    return sprite
}

// Boxes with windows. A window is lit or not by its own fixed number, so that
// lights go on and off one by one when the share of lit windows changes.
function facade() {
    return new THREE.ShaderMaterial({
        uniforms: { haze: { value: new THREE.Color(HAZE) } },
        vertexShader: `
            attribute vec3 tint;
            attribute vec3 traits; // seed, lit share, chosen
            flat varying vec3 vTint, vTraits, vNormal2, vSize;
            varying vec3 vLocal;
            varying float vDepth;
            void main() {
                vTint = tint;
                vTraits = traits;
                vNormal2 = normal;
                vSize = vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2]));
                vLocal = (position + vec3(0.5, 0.0, 0.5)) * vSize;
                vec4 at = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
                vDepth = -at.z;
                gl_Position = projectionMatrix * at;
            }`,
        fragmentShader: `
            uniform vec3 haze;
            flat varying vec3 vTint, vTraits, vNormal2, vSize;
            varying vec3 vLocal;
            varying float vDepth;
            float hash(vec3 p) {
                return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            }
            void main() {
                vec3 wall = mix(vec3(0.13, 0.13, 0.19), vTint, 0.2) * (0.75 + 0.5 * fract(vTraits.x * 7.0));
                float sun = max(0.0, dot(vNormal2, normalize(vec3(-0.8, 0.35, 0.45))));
                vec3 color = wall * (vec3(0.42, 0.45, 0.62) + vec3(1.0, 0.6, 0.4) * sun);
                if (vNormal2.y < 0.5) {
                    bool wide = abs(vNormal2.z) > 0.5;
                    float along = wide ? vLocal.x : vLocal.z;
                    float room = wide ? vSize.x : vSize.z;
                    float count = max(1.0, floor(room / 2.1));
                    vec2 at = vec2(along / room * count, vLocal.y / ${FLOOR.toFixed(1)});
                    vec2 cell = floor(at);
                    vec2 part = fract(at);
                    vec2 soft = fwidth(at);
                    float side = wide ? vNormal2.z : vNormal2.x * 2.0;
                    float own = hash(vec3(cell, vTraits.x * 91.0 + side));
                    float pane = smoothstep(0.2 - soft.x, 0.2 + soft.x, part.x) * smoothstep(0.8 + soft.x, 0.8 - soft.x, part.x)
                               * smoothstep(0.28 - soft.y, 0.28 + soft.y, part.y) * smoothstep(0.82 + soft.y, 0.82 - soft.y, part.y);
                    // At the street: no windows on the long sides, but a door.
                    float street = wide ? step(at.y, 1.0) : 0.0;
                    pane *= 1.0 - street;
                    float half2 = min(0.9, room * 0.2);
                    float door = street * step(abs(along - room * 0.5), half2) * step(vLocal.y, 2.0);
                    // The part of a storey that is still being built has none.
                    pane *= step(cell.y + 0.9, vSize.y / ${FLOOR.toFixed(1)});
                    float on = step(own, vTraits.y);
                    // From far away, windows blend into their average.
                    float far = smoothstep(0.35, 0.9, max(soft.x, soft.y));
                    pane = mix(pane, 0.32, far);
                    on = mix(on, vTraits.y, far);
                    color = mix(color, vTraits.y > 0.0 ? vec3(0.95, 0.62, 0.28) : vec3(0.03, 0.03, 0.05), door);
                    vec3 lamp = mix(vec3(1.0, 0.72, 0.32), vec3(1.0, 0.9, 0.68), fract(own * 37.0));
                    color = mix(color, mix(vec3(0.05, 0.06, 0.11), lamp * 1.15, on), pane);
                }
                color = mix(color, vec3(1.0), vTraits.z * 0.35);
                color = mix(haze, color, exp(-pow(vDepth * 0.0011, 2.0)));
                gl_FragColor = vec4(color, 1.0);
                #include <colorspace_fragment>
            }`,
    })
}

function sky() {
    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1400, 32, 16),
        new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            vertexShader: `
                varying vec3 way;
                void main() {
                    way = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }`,
            fragmentShader: `
                varying vec3 way;
                void main() {
                    vec3 d = normalize(way);
                    float west = max(0.0, dot(normalize(d.xz), normalize(vec2(-0.8, 0.45))));
                    vec3 low = mix(vec3(0.07, 0.065, 0.14), vec3(0.85, 0.32, 0.14), west * west);
                    vec3 high = vec3(0.012, 0.018, 0.06);
                    vec3 color = mix(low, high, smoothstep(-0.02, 0.55, d.y));
                    gl_FragColor = vec4(color, 1.0);
                    #include <colorspace_fragment>
                }`,
        }),
    )
    dome.frustumCulled = false
    dome.renderOrder = -1
    return dome
}

function drawDataCity(scene: THREE.Scene, input: any, drawing: any) {
    const data = validateCity(input)
    const { camera, controls, renderer } = drawing.data
    const canvas = renderer.domElement as HTMLCanvasElement
    const walking = typeof controls?.lock === 'function'
    const { buildings } = data
    const plan = planCity(data)
    const unit = data.unit ?? 'items'
    const blockOf = new Map(data.blocks.map((b, i) => [b.id, i]))
    const districtOf = data.blocks.map((b) =>
        data.districts.findIndex((d) => d.id === b.district),
    )
    const home = buildings.map((b) => blockOf.get(b.block)!)
    const colorOf = (district: number) => COLORS[district % COLORS.length]
    const totals = buildings.map((b) => b.amounts.reduce((s, n) => s + n, 0))
    const reduced = () =>
        !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    // --- Ground ---
    scene.background = new THREE.Color('#141627')
    scene.fog = new THREE.FogExp2(HAZE, 0.0011)
    scene.add(sky(), new THREE.HemisphereLight(0x8a93c9, 0x2a2433, 1.5))
    const sunset = new THREE.DirectionalLight(0xffa070, 1.3)
    sunset.position.set(-80, 35, 45)
    scene.add(sunset)
    const land = new THREE.Mesh(
        new THREE.PlaneGeometry(3000, 3000),
        new THREE.MeshLambertMaterial({ color: '#34333f' }),
    )
    land.rotation.x = -Math.PI / 2
    land.position.y = -0.25
    scene.add(land)
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const place = new THREE.Matrix4()
    const at = new THREE.Vector3()
    const size = new THREE.Vector3()
    const upright = new THREE.Quaternion()
    const put = (
        mesh: THREE.InstancedMesh,
        i: number,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
    ) =>
        mesh.setMatrixAt(
            i,
            place.compose(at.set(x, y, z), upright, size.set(w, h, d)),
        )
    const slabs = new THREE.InstancedMesh(
        box,
        new THREE.MeshLambertMaterial(),
        plan.blocks.length,
    )
    plan.blocks.forEach(({ index, rect }, i) => {
        put(
            slabs,
            i,
            rect.x + rect.w / 2,
            -0.25,
            rect.z + rect.d / 2,
            rect.w,
            0.25,
            rect.d,
        )
        slabs.setColorAt(
            i,
            new THREE.Color('#4a4a5c').lerp(
                new THREE.Color(colorOf(districtOf[index])),
                0.22,
            ),
        )
    })
    scene.add(slabs)
    // Every lot has a bit of green, which shows until something is built.
    const lots = new THREE.InstancedMesh(
        box,
        new THREE.MeshLambertMaterial({ color: '#3d4d42' }),
        buildings.length,
    )
    plan.buildings.forEach((p, i) =>
        put(lots, i, p.x, 0, p.z, p.w * 0.98, 0.06, p.d * 0.98),
    )
    scene.add(lots)

    const middle: number[] = [] // lines along the avenues
    for (const { rect: r } of plan.districts) {
        const m = AVENUE / 4
        const [x0, x1, z0, z1] = [
            r.x - m,
            r.x + r.w + m,
            r.z - m,
            r.z + r.d + m,
        ]
        const y = -0.2
        middle.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1)
        middle.push(x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0)
    }
    const marking = new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.Float32BufferAttribute(middle, 3),
        ),
        new THREE.LineDashedMaterial({
            color: '#a59f8d',
            dashSize: 3,
            gapSize: 4,
            transparent: true,
            opacity: 0.5,
        }),
    )
    marking.computeLineDistances()
    scene.add(marking)

    // Street lamps along the long sides of the blocks.
    const lamps: number[] = []
    for (const { rect: r } of plan.blocks) {
        const n = Math.max(1, Math.round(r.w / 18))
        for (let i = 0; i < n; i++) {
            const x = r.x + ((i + 0.5) / n) * r.w
            lamps.push(x, 4.6, r.z + 0.4, x, 4.6, r.z + r.d - 0.4)
        }
    }
    const posts = new THREE.InstancedMesh(
        box,
        new THREE.MeshLambertMaterial({ color: '#55556a' }),
        lamps.length / 3,
    )
    for (let i = 0; i < lamps.length / 3; i++)
        put(posts, i, lamps[i * 3], 0, lamps[i * 3 + 2], 0.14, 4.6, 0.14)
    const bulb = document.createElement('canvas')
    bulb.width = bulb.height = 64
    const ink = bulb.getContext('2d')!
    const fade = ink.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, 'rgba(255,236,190,1)')
    fade.addColorStop(0.15, 'rgba(255,214,140,.7)')
    fade.addColorStop(1, 'rgba(255,190,110,0)')
    ink.fillStyle = fade
    ink.fillRect(0, 0, 64, 64)
    scene.add(
        posts,
        new THREE.Points(
            new THREE.BufferGeometry().setAttribute(
                'position',
                new THREE.Float32BufferAttribute(lamps, 3),
            ),
            new THREE.PointsMaterial({
                map: new THREE.CanvasTexture(bulb),
                size: 3.4,
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            }),
        ),
    )

    // --- Buildings ---
    const shapes = buildings.map(shapeOf)
    const parts = shapes.flatMap((s, i) =>
        s.tiers.map(([high, wide]) => ({ i, high, wide })),
    )
    const walls = box.clone()
    const traits = new THREE.InstancedBufferAttribute(
        new Float32Array(parts.length * 3),
        3,
    )
    const tints = new Float32Array(parts.length * 3)
    parts.forEach(({ i }, k) => {
        new THREE.Color(colorOf(districtOf[home[i]])).toArray(tints, k * 3)
        traits.setX(k, noise(buildings[i].id, 3))
    })
    walls.setAttribute('tint', new THREE.InstancedBufferAttribute(tints, 3))
    walls.setAttribute('traits', traits)
    const towers = new THREE.InstancedMesh(walls, facade(), parts.length)
    towers.frustumCulled = false
    scene.add(towers)
    const houses = shapes.flatMap((s, i) => (s.roof ? [i] : []))
    const roofs = new THREE.InstancedMesh(
        new THREE.ConeGeometry(Math.SQRT1_2, 1, 4)
            .rotateY(Math.PI / 4)
            .translate(0, 0.5, 0),
        new THREE.MeshLambertMaterial({ flatShading: true }),
        Math.max(1, houses.length),
    )
    roofs.count = houses.length
    roofs.frustumCulled = false
    houses.forEach((i, k) =>
        roofs.setColorAt(
            k,
            new THREE.Color('#6b4a48').lerp(
                new THREE.Color(colorOf(districtOf[home[i]])),
                0.3,
            ),
        ),
    )
    scene.add(roofs)

    // --- State ---
    // Starts in the last year in which anything was added.
    let year = data.end // what is shown now, between years while it moves
    while (
        year > data.start &&
        !buildings.some((b) => b.amounts[year - data.start])
    )
        year--
    let goal = year
    let playing = false
    let selected: number | undefined
    const heights = buildings.map(() => 0)
    let standing: Rect[] = []
    function raise() {
        buildings.forEach((b, i) => {
            heights[i] = heightOf(amountAt(b.amounts, data.start, year))
        })
        parts.forEach(({ i, high, wide }, k) => {
            const p = plan.buildings[i]
            const h = heights[i] * high
            put(towers, k, p.x, 0, p.z, p.w * wide, h, p.d * wide)
            traits.setY(k, litAt(buildings[i].amounts, data.start, year))
            traits.setZ(k, i === selected ? 1 : 0)
        })
        traits.needsUpdate = true
        towers.instanceMatrix.needsUpdate = true
        towers.computeBoundingSphere()
        houses.forEach((i, k) => {
            const p = plan.buildings[i]
            const h = heights[i] ? Math.min(p.w, p.d) * 0.35 : 0
            put(roofs, k, p.x, heights[i], p.z, p.w * 1.06, h, p.d * 1.06)
        })
        roofs.instanceMatrix.needsUpdate = true
        standing = plan.buildings
            .filter((_, i) => heights[i] > 0)
            .map((p) => ({
                x: p.x - p.w / 2,
                z: p.z - p.d / 2,
                w: p.w,
                d: p.d,
            }))
    }

    // --- Names ---
    const tallest = new Map<number, number>()
    buildings.forEach((_, i) => {
        const d = districtOf[home[i]]
        tallest.set(d, Math.max(tallest.get(d) ?? 0, heightOf(totals[i])))
    })
    const tags = [
        ...plan.districts.map(({ index, rect }) => {
            const tag = nameTag(data.districts[index].label, colorOf(index), 9)
            tag.position.set(
                rect.x + rect.w / 2,
                tallest.get(index)! + 12,
                rect.z + rect.d / 2,
            )
            return tag
        }),
        ...plan.blocks
            .slice()
            .sort((a, b) => b.rect.w * b.rect.d - a.rect.w * a.rect.d)
            .map(({ index, rect }) => {
                const tag = nameTag(data.blocks[index].label, '#ffffff', 4.2)
                tag.position.set(rect.x + rect.w / 2, 3, rect.z + rect.d + 1)
                return tag
            }),
    ]
    tags.forEach((t) => {
        t.raycast = () => {}
        t.visible = !walking
        scene.add(t)
    })
    // Street signs at two corners of each block, for walkers.
    const corners = plan.blocks.flatMap(({ index, rect: r }) => {
        if (!walking) return []
        const { map, aspect } = lettering(
            data.blocks[index].label,
            '#ffffff',
            '#1d5c3f',
        )
        return [
            [r.x + 0.6, r.z + r.d - 0.6],
            [r.x + r.w - 0.6, r.z + 0.6],
        ].map(([x, z]) => {
            const post = new THREE.Mesh(
                box,
                new THREE.MeshLambertMaterial({ color: '#8b8ba0' }),
            )
            post.scale.set(0.12, 3.9, 0.12)
            post.position.set(x, 0, z)
            const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map }))
            sign.scale.set(0.75 * aspect, 0.75, 1)
            sign.position.set(x, 4.1, z)
            sign.raycast = () => {}
            const both = new THREE.Group()
            both.add(post, sign)
            scene.add(both)
            return both
        })
    })
    // Names over the doors are made when somebody comes near.
    const signs = new Map<number, THREE.Mesh>()
    const doorway = new THREE.PlaneGeometry(1, 1)
    function hang() {
        buildings.forEach((b, i) => {
            const p = plan.buildings[i]
            const far = Math.hypot(
                camera.position.x - p.x,
                camera.position.y,
                camera.position.z - p.z,
            )
            let sign = signs.get(i)
            if (!sign && far < NEAR && heights[i]) {
                const { map, aspect } = lettering(b.label, '#fff3d6', '#26293b')
                sign = new THREE.Mesh(
                    doorway,
                    new THREE.MeshBasicMaterial({ map }),
                )
                const high = Math.min(1.1, (p.w * 0.94) / aspect)
                sign.scale.set(high * aspect, high, 1)
                sign.position.set(p.x, 2.65, p.z + p.front * (p.d / 2 + 0.06))
                if (p.front < 0) sign.rotation.y = Math.PI
                sign.raycast = () => {}
                scene.add(sign)
                signs.set(i, sign)
            }
            if (sign && far > NEAR * 2) {
                scene.remove(sign)
                const material = sign.material as THREE.MeshBasicMaterial
                material.map!.dispose()
                material.dispose()
                signs.delete(i)
            } else if (sign) sign.visible = heights[i] > 0
        })
        for (const c of corners)
            c.visible = c.children[0].position.distanceTo(camera.position) < 120
    }
    const seen = new THREE.Vector3()
    function tidy() {
        if (walking) return
        camera.updateMatrixWorld()
        const [w, h] = [canvas.clientWidth || 1, canvas.clientHeight || 1]
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        const free = uncrowded(
            tags.map((t) => {
                const far = camera.position.distanceTo(t.position)
                const scale = h / 2 / half / far
                seen.copy(t.position).project(camera)
                return {
                    x: (seen.x * w) / 2,
                    y: (seen.y * h) / 2,
                    width: t.scale.x * scale,
                    height: t.scale.y * scale,
                }
            }),
        )
        tags.forEach((t, k) => (t.visible = free[k]))
    }

    // --- Details ---
    const number = (n: number) => Math.round(n).toLocaleString('en')
    const address = (i: number) =>
        `${data.districts[districtOf[home[i]]].label} / ${data.blocks[home[i]].label}`
    const shownYear = () => Math.round(goal)
    function details(i: number) {
        const b = buildings[i]
        const most = Math.max(1, ...b.amounts)
        const bars = b.amounts
            .map((n, k) => {
                const y = data.start + k
                const tall = n ? Math.max(2, Math.round((n / most) * 40)) : 1
                return `<span title="${y}: ${number(n)}" style="flex:1;height:${tall}px;background:${y === shownYear() ? '#fff' : n ? '#ffb84d' : '#3a4560'}"></span>`
            })
            .join('')
        const now = amountAt(b.amounts, data.start, shownYear())
        const last = b.amounts.reduce((l, n, k) => (n ? data.start + k : l), 0)
        const examples = (b.examples ?? [])
            .map(
                (e) =>
                    `<li>${escapeHtml(e.label)}${e.year ? ` <span style="color:#a9bdd6">${e.year}</span>` : ''}</li>`,
            )
            .join('')
        const link = new URL(location.href)
        link.searchParams.set('controls', walking ? 'orbit' : 'walking')
        link.searchParams.set('at', b.id)
        link.searchParams.set('year', String(shownYear()))
        showOverlay(
            `<h3 style="margin:0 0 4px">${escapeHtml(b.label)}</h3>` +
                `<p style="margin:4px 0;color:#a9bdd6">${escapeHtml(address(i))}</p>` +
                `<p style="margin:4px 0">${number(now)} ${escapeHtml(unit)} by ${shownYear()}${shownYear() < data.end ? ` (${number(totals[i])} by ${data.end})` : ''}. Last added to in ${last}.</p>` +
                `<div style="display:flex;align-items:flex-end;gap:1px;height:42px;margin:8px 0 2px">${bars}</div>` +
                `<div style="display:flex;justify-content:space-between;color:#a9bdd6;font-size:12px"><span>${data.start}</span><span>${data.end}</span></div>` +
                (examples
                    ? `<p style="margin:8px 0 2px;color:#a9bdd6">Some of them</p><ul style="padding-left:18px;margin:2px 0">${examples}</ul>`
                    : '') +
                `<p style="margin:10px 0 0"><a href="${escapeHtml(link.href)}" style="color:#9fd0ff">${walking ? 'See it from above' : 'Walk to this building'}</a></p>`,
        )
    }
    // A beam and a name above the chosen building, also visible behind others.
    const beam = new THREE.Mesh(
        box,
        new THREE.MeshBasicMaterial({
            color: '#ffe9b0',
            transparent: true,
            opacity: 0.4,
            depthTest: false,
            depthWrite: false,
            fog: false,
        }),
    )
    beam.visible = false
    beam.raycast = () => {}
    scene.add(beam)
    let badge: THREE.Sprite | undefined
    function mark() {
        if (badge) {
            scene.remove(badge)
            badge.material.map!.dispose()
            badge.material.dispose()
            badge = undefined
        }
        beam.visible = selected !== undefined && !walking
        if (selected === undefined || walking) return
        const { x, z } = plan.buildings[selected]
        const top = heightOf(totals[selected])
        beam.position.set(x, 0, z)
        beam.scale.set(0.5, top + 16, 0.5)
        badge = nameTag(buildings[selected].label, '#ffe9b0', 5)
        badge.position.set(x, top + 19, z)
        badge.raycast = () => {}
        scene.add(badge)
    }
    function select(i?: number) {
        selected = i
        mark()
        raise()
        if (i === undefined) hideOverlay()
        else details(i)
    }
    function visit(x: number, z: number, distance: number, side = 0) {
        if (walking) return
        const from = camera.position.clone()
        const target = controls.target.clone()
        const aim = new THREE.Vector3(x, 4, z)
        const to = aim.clone().add(
            // Buildings are seen from their street, and steeply, over the others.
            side
                ? new THREE.Vector3(0, distance * 0.82, distance * 0.57 * side)
                : new THREE.Vector3(0, distance * 0.55, distance * 0.83),
        )
        flight = { from, target, aim, to, t: reduced() ? 1 : 0 }
    }
    let flight:
        | {
              from: THREE.Vector3
              target: THREE.Vector3
              aim: THREE.Vector3
              to: THREE.Vector3
              t: number
          }
        | undefined

    // --- Controls ---
    const bar = document.createElement('div')
    bar.id = 'datacity-controls'
    bar.style.cssText =
        'position:fixed;left:12px;top:76px;z-index:10000;width:262px;max-height:calc(100vh - 100px);overflow:auto;box-sizing:border-box;padding:10px 12px;border-radius:6px;background:rgba(16,24,38,.86);color:#fff;font:13px/1.5 system-ui'
    for (const type of ['keydown', 'keyup', 'pointerdown', 'wheel'])
        bar.addEventListener(type, (e) => e.stopPropagation())
    const block = (css = '') => {
        const div = document.createElement('div')
        div.style.cssText = css
        bar.append(div)
        return div
    }
    const button = (parent: HTMLElement, text: string, act: () => void) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = text
        b.style.cssText =
            'margin:2px 4px 2px 0;padding:3px 9px;border:0;border-radius:4px;background:#24344c;color:#fff;font:inherit;text-align:left;cursor:pointer;overflow-wrap:anywhere'
        b.addEventListener('click', () => {
            act()
            b.blur()
        })
        parent.append(b)
        return b
    }
    block().textContent = `${data.title ?? 'Data city'} · ${number(buildings.length)} buildings`
    const time = block('display:flex;align-items:center;gap:8px;margin:4px 0')
    const play = button(time, '▶', () => {
        if (!playing && goal >= data.end) year = goal = data.start
        playing = !playing
        if (playing && reduced()) playing = false
        if (!playing) goal = Math.round(goal)
        renew()
    })
    play.setAttribute('aria-label', 'Play the years')
    const slider = document.createElement('input')
    slider.type = 'range'
    slider.min = String(data.start)
    slider.max = String(data.end)
    slider.step = '1'
    slider.style.cssText = 'flex:1;min-width:0'
    slider.setAttribute('aria-label', 'Year')
    const clock = document.createElement('strong')
    clock.id = 'datacity-year'
    clock.style.fontSize = '18px'
    time.append(slider, clock)
    slider.addEventListener('input', () => {
        playing = false
        travel(Number(slider.value))
    })
    const count = block('color:#a9bdd6')
    const news = block('margin:6px 0')
    block('color:#a9bdd6;margin:2px 0 6px').textContent =
        `Lit windows: the share of ${unit} added in the last three years.`
    const places = block()
    plan.districts.forEach(({ index, rect }) => {
        const b = button(places, data.districts[index].label, () =>
            visit(
                rect.x + rect.w / 2,
                rect.z + rect.d / 2,
                Math.max(rect.w, rect.d) * 1.5 + 30,
            ),
        )
        b.style.borderLeft = `4px solid ${colorOf(index)}`
        b.disabled = walking
    })
    if (!walking) {
        const views = block('margin-top:4px')
        button(views, 'Whole city', () => overview(true))
        button(views, 'Walk', () => {
            const url = new URL(location.href)
            url.searchParams.set('controls', 'walking')
            url.searchParams.set('year', String(shownYear()))
            url.searchParams.delete('at')
            location.assign(url.href)
        })
    } else
        block('color:#a9bdd6;margin-top:4px').textContent =
            'Q and E: a year back or on. Click a building for its details.'
    const where = block('margin-top:4px;font-weight:600')
    document.body.append(bar)

    function travel(to: number) {
        goal = Math.min(data.end, Math.max(data.start, to))
        if (reduced()) year = goal
        raise()
        renew()
    }
    function renew() {
        const y = shownYear()
        const k = y - data.start
        play.textContent = playing ? '❚❚' : '▶'
        slider.value = String(y)
        slider.setAttribute('aria-valuetext', String(y))
        clock.textContent = String(y)
        const sum = buildings.reduce(
            (s, b) => s + amountAt(b.amounts, data.start, y),
            0,
        )
        const added = buildings.reduce((s, b) => s + b.amounts[k], 0)
        count.textContent = `${number(sum)} ${unit}, ${number(added)} of them ${k ? 'new' : `from ${y} or before`}`
        news.replaceChildren()
        const busy = buildings
            .map((b, i) => ({ i, n: b.amounts[k] }))
            .filter(({ n }) => n)
            .sort((a, b) => b.n - a.n)
            .slice(0, 5)
        news.append(
            busy.length ? 'Built most this year:' : 'Nothing was built.',
        )
        for (const { i, n } of busy) {
            const b = button(
                news,
                `${data.blocks[home[i]].label} / ${buildings[i].label} · ${number(n)}`,
                () => {
                    select(i)
                    visit(
                        plan.buildings[i].x,
                        plan.buildings[i].z,
                        110 + heights[i] * 1.5,
                        plan.buildings[i].front,
                    )
                },
            )
            b.style.display = 'block'
            b.style.borderLeft = `4px solid ${colorOf(districtOf[home[i]])}`
        }
        if (selected !== undefined && !playing) details(selected)
    }

    // --- Pointer ---
    const tooltip = document.createElement('div')
    tooltip.style.cssText =
        'position:fixed;display:none;z-index:10001;max-width:340px;padding:4px 8px;border-radius:4px;background:#172134;color:#fff;font:13px system-ui;pointer-events:none'
    document.body.append(tooltip)
    const ray = new THREE.Raycaster()
    function pick(x: number, y: number): number | undefined {
        ray.setFromCamera(new THREE.Vector2(x, y), camera)
        const hit = ray.intersectObject(towers, false)[0]
        const i = hit && parts[hit.instanceId!].i
        return i !== undefined && heights[i] ? i : undefined
    }
    const pointed = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect()
        return pick(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            -((e.clientY - r.top) / r.height) * 2 + 1,
        )
    }
    if (walking) {
        canvas.addEventListener('click', () => {
            if (controls.isLocked) select(pick(0, 0))
        })
        window.addEventListener('keydown', (e) => {
            if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
            const by = e.code === 'KeyE' ? 1 : e.code === 'KeyQ' ? -1 : 0
            if (!by) return
            playing = false
            travel(Math.round(goal) + by)
        })
    } else {
        let press: { x: number; y: number } | undefined
        canvas.addEventListener('pointerdown', (e) => {
            press = { x: e.clientX, y: e.clientY }
            flight = undefined
        })
        canvas.addEventListener('pointermove', (e) => {
            const i = e.buttons ? undefined : pointed(e)
            canvas.style.cursor = i === undefined ? '' : 'pointer'
            tooltip.style.display = i === undefined ? 'none' : 'block'
            if (i === undefined) return
            tooltip.textContent = `${buildings[i].label} · ${address(i)} · ${number(amountAt(buildings[i].amounts, data.start, shownYear()))} ${unit}`
            tooltip.style.left =
                Math.min(e.clientX + 14, window.innerWidth - 350) + 'px'
            tooltip.style.top = e.clientY + 14 + 'px'
        })
        canvas.addEventListener('pointerleave', () => {
            tooltip.style.display = 'none'
        })
        canvas.addEventListener('pointerup', (e) => {
            const still =
                press &&
                Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5
            press = undefined
            if (still) select(pointed(e))
        })
    }

    // --- View ---
    function overview(fly = false) {
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        const far = Math.max(
            (plan.width * 0.65) / half / camera.aspect,
            (plan.depth * 0.62) / half,
        )
        if (fly) return visit(0, 0, far)
        camera.position.set(0, far * 0.55, far * 0.83)
        controls?.target?.set(0, 0, 0)
        controls?.update?.()
    }
    const query = new URLSearchParams(location.search)
    const asked = Number(query.get('year'))
    if (asked >= data.start && asked <= data.end) year = goal = asked
    const wanted = buildings.findIndex((b) => b.id === query.get('at'))
    camera.far = 3200
    raise()
    if (walking) {
        camera.near = 0.2
        camera.fov = 65
        camera.updateProjectionMatrix()
        instantiateCollision(drawing, 0, {
            slide: (position, velocity, dt) =>
                walk(
                    position,
                    { x: velocity.x * dt, z: velocity.z * dt },
                    standing,
                    plan,
                ),
            groundAt: () => undefined, // the plane at 0
        })
        // In front of the building asked for, or of the largest one.
        const start = wanted >= 0 ? wanted : totals.indexOf(Math.max(...totals))
        const p = plan.buildings[start]
        const eyes = PhysicsConfig.PLAYER_SIZE
        const door = p.z + (p.front * p.d) / 2
        camera.position.set(p.x - p.front * 3, eyes, door + p.front * 9)
        camera.lookAt(p.x - p.front, eyes + 2, door)
        enableWalking(drawing)
    } else {
        camera.near = 1
        camera.fov = 40
        // Moves the picture to the right, since the panel covers the left.
        const { clientWidth: w, clientHeight: h } = canvas
        if (w && h) camera.setViewOffset(w, h, -w * 0.08, 0, w, h)
        camera.updateProjectionMatrix()
        overview()
        if (controls) controls.maxPolarAngle = Math.PI * 0.49
        controls?.addEventListener?.('change', tidy)
        if (wanted >= 0) {
            select(wanted)
            visit(
                plan.buildings[wanted].x,
                plan.buildings[wanted].z,
                110 + heights[wanted] * 1.5,
                plan.buildings[wanted].front,
            )
        }
    }
    renew()
    tidy()

    let before = 0
    let frame = 0
    drawing.data.tick = (now: number) => {
        const dt = Math.min(0.1, (now - before) / 1000)
        before = now
        if (playing) {
            const was = shownYear()
            goal = Math.min(data.end, goal + dt / SECONDS)
            year = goal
            raise()
            if (goal >= data.end) playing = false
            if (shownYear() !== was || !playing) renew()
        } else if (year !== goal) {
            const step = dt * Math.max(2, Math.abs(goal - year) * 3)
            year =
                Math.abs(goal - year) <= step
                    ? goal
                    : year + Math.sign(goal - year) * step
            raise()
        }
        if (flight) {
            flight.t = Math.min(1, flight.t + dt / 1.4)
            const t = flight.t * flight.t * (3 - 2 * flight.t)
            camera.position.lerpVectors(flight.from, flight.to, t)
            controls.target.lerpVectors(flight.target, flight.aim, t)
            controls.update()
            if (flight.t === 1) flight = undefined
        }
        if (frame++ % 12 === 0) {
            hang()
            if (walking) {
                const { x, z } = camera.position
                const here = plan.blocks.find(
                    ({ rect: r }) =>
                        x > r.x - 4 &&
                        x < r.x + r.w + 4 &&
                        z > r.z - 4 &&
                        z < r.z + r.d + 4,
                )
                where.textContent = here
                    ? `${data.districts[districtOf[here.index]].label} / ${data.blocks[here.index].label}`
                    : 'On the avenue'
            }
        }
        if (walking) updateOutdoorWalking(drawing)
    }
}

const dataCityDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawDataCity, dataSrc: 'npm_city', dataType: 'json' }],
    eventListeners: null,
    animationCallback: (
        _renderer: THREE.WebGLRenderer,
        _timestamp: number,
        drawing: any,
    ) => drawing.data.tick?.(performance.now()),
    data: {
        staticBoxes: [],
        movingMeshes: [],
        worldMeshes: [],
        collision: null,
    },
    sceneConfig: {
        startPosition: { x: 0, y: 200, z: 260 },
        clippingPlane: 3200,
        background: 0x141627,
    },
}

export { dataCityDrawing }
