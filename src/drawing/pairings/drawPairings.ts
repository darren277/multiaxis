import * as THREE from 'three'
import * as TWEEN from '@tweenjs/tween.js'

import {
    asMarkdown,
    dealer,
    sameHand,
    source,
    validatePairings,
    wrap,
} from './layout'
import type { Hand, PairCard } from './layout'

const NIGHT = '#0b1423'
const PAPER = '#f6f1e7'
const INK = '#10151e'
const COLORS = ['#2c6da4', '#b2571d'] // first and second deck
const WIDTH = 10
const HEIGHT = 13
const GAP = 1.4
const PIXELS = 90 // per unit

function roundedCard() {
    const [w, h, r] = [WIDTH / 2, HEIGHT / 2, 0.45]
    const shape = new THREE.Shape()
    shape.moveTo(-w + r, -h)
    shape.lineTo(w - r, -h)
    shape.quadraticCurveTo(w, -h, w, -h + r)
    shape.lineTo(w, h - r)
    shape.quadraticCurveTo(w, h, w - r, h)
    shape.lineTo(-w + r, h)
    shape.quadraticCurveTo(-w, h, -w, h - r)
    shape.lineTo(-w, -h + r)
    shape.quadraticCurveTo(-w, -h, -w + r, -h)
    const geometry = new THREE.ShapeGeometry(shape, 8)
    // Texture coordinates over the whole card.
    const at = geometry.attributes.position
    const uv = geometry.attributes.uv
    for (let i = 0; i < at.count; i++)
        uv.setXY(i, at.getX(i) / WIDTH + 0.5, at.getY(i) / HEIGHT + 0.5)
    return geometry
}

function picture(paint: (c: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH * PIXELS
    canvas.height = HEIGHT * PIXELS
    paint(canvas.getContext('2d')!)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    return map
}

const font = (size: number, weight = 400, family = 'Georgia, serif') =>
    `${weight} ${size}px ${family}`

function face(card: PairCard, label: string, color: string) {
    return picture((c) => {
        const [w, h] = [c.canvas.width, c.canvas.height]
        const margin = 62
        const room = w - margin * 2
        const lines = (text: string) =>
            wrap(text, room, (t) => c.measureText(t).width)
        c.fillStyle = PAPER
        c.fillRect(0, 0, w, h)
        c.fillStyle = color
        c.fillRect(0, 0, w, 92)
        c.textBaseline = 'middle'
        c.fillStyle = '#ffffff'
        c.font = font(36, 700, 'system-ui, sans-serif')
        c.fillText(label, margin, 48)

        c.textBaseline = 'alphabetic'
        c.fillStyle = INK
        c.font = font(42, 700, 'system-ui, sans-serif')
        let title = lines(card.title)
        if (title.length > 3) {
            title = title.slice(0, 3)
            title[2] = title[2].replace(/.{0,2}$/, '…')
        }
        let y = 162
        for (const line of title) {
            c.fillText(line, margin, y)
            y += 50
        }
        const from = source(card)
        if (from) {
            c.fillStyle = '#5b6472'
            c.font = font(30, 500, 'system-ui, sans-serif')
            c.fillText(lines(from)[0], margin, y)
            y += 26
        }
        c.fillStyle = color
        c.fillRect(margin, y, 90, 5)
        y += 28
        // The largest size at which the whole text fits.
        c.fillStyle = INK
        let size = 58
        let body: string[]
        do {
            size -= 2
            c.font = font(size, 500)
            body = lines(card.text)
        } while (size > 22 && y + body.length * size * 1.36 > h - 50)
        const fits = Math.floor((h - 50 - y) / (size * 1.36))
        if (body.length > fits) {
            body = body.slice(0, fits)
            body[fits - 1] = body[fits - 1].replace(/.{0,2}$/, '…')
        }
        for (const line of body) {
            y += size * 1.36
            c.fillText(line, margin, y)
        }
    })
}

function back(label: string, color: string) {
    return picture((c) => {
        const [w, h] = [c.canvas.width, c.canvas.height]
        c.fillStyle = color
        c.fillRect(0, 0, w, h)
        c.strokeStyle = 'rgba(255,255,255,.75)'
        c.lineWidth = 6
        c.strokeRect(44, 44, w - 88, h - 88)
        c.fillStyle = '#ffffff'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = font(90, 700, 'system-ui, sans-serif')
        const text = wrap(label, w - 160, (t) => c.measureText(t).width)
        text.forEach((line, i) =>
            c.fillText(line, w / 2, h / 2 + (i - (text.length - 1) / 2) * 104),
        )
    })
}

function drawPairings(scene: THREE.Scene, input: any, drawing: any) {
    const data = validatePairings(input)
    const { camera, controls, renderer, tweenGroup } = drawing.data
    const labels: [string, string] = [data.decks[0].label, data.decks[1].label]
    const still = () =>
        !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    scene.background = new THREE.Color(NIGHT)

    // --- Cards ---
    const shape = roundedCard()
    const backs = labels.map((label, i) => back(label, COLORS[i]))
    function makeCard(side: number, card?: PairCard) {
        const group = new THREE.Group()
        const front = new THREE.Mesh(
            shape,
            new THREE.MeshBasicMaterial({
                map: card
                    ? face(card, labels[side], COLORS[side])
                    : backs[side],
            }),
        )
        const rear = new THREE.Mesh(
            shape,
            new THREE.MeshBasicMaterial({ map: backs[side] }),
        )
        rear.rotation.y = Math.PI
        rear.position.z = -0.03
        group.add(front, rear)
        group.userData = { side, front }
        return group
    }
    function dispose(card: THREE.Group) {
        scene.remove(card)
        const material = card.userData.front.material
        material.map.dispose()
        material.dispose()
    }

    const spot = (side: number) =>
        new THREE.Vector3(((side ? 1 : -1) * (WIDTH + GAP)) / 2, 0, 0)
    const deckSpot = (side: number) =>
        new THREE.Vector3((side ? 1 : -1) * (WIDTH * 1.5 + GAP * 2.2), 0, -9)
    const decks = labels.map((_, side) => {
        const pile = new THREE.Group()
        for (let i = 0; i < 5; i++) {
            const card = makeCard(side)
            card.position.set(i * 0.12, i * 0.12, i * 0.12)
            pile.add(card)
        }
        pile.position.copy(deckSpot(side))
        scene.add(pile)
        return pile
    })

    // --- Dealing ---
    const deal = dealer(data)
    const KEY = 'pairings:' + (data.title ?? labels.join(' × '))
    let chance = !data.pairs.length
    const past: Hand[] = []
    let at = -1
    let table: THREE.Group[] = []
    let kept: Hand[] = []
    try {
        kept = JSON.parse(localStorage.getItem(KEY) ?? '[]')
        if (!Array.isArray(kept)) kept = []
    } catch {
        kept = []
    }
    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(kept))
        } catch {
            // Without storage, kept pairs last until the page closes.
        }
    }

    function fly(
        card: THREE.Group,
        to: THREE.Vector3,
        turn: number,
        time: number,
        done?: () => void,
    ) {
        if (still()) {
            card.position.copy(to)
            card.rotation.y = turn
            done?.()
            return
        }
        const [from, begin] = [card.position.clone(), card.rotation.y]
        new TWEEN.Tween({ t: 0 }, tweenGroup)
            .to({ t: 1 }, time)
            .easing(TWEEN.Easing.Cubic.InOut)
            .onUpdate(({ t }) => {
                card.position.lerpVectors(from, to, t)
                card.position.z += Math.sin(t * Math.PI) * 3
                card.rotation.y = begin + (turn - begin) * t
            })
            .onComplete(() => done?.())
            .start()
    }
    function lay(hand: Hand) {
        for (const card of table) {
            const away = spot(card.userData.side).setY(-34)
            fly(card, away, 0, 550, () => dispose(card))
        }
        table = hand.cards.map((c, side) => {
            const card = makeCard(side, c)
            card.position.copy(deckSpot(side))
            card.rotation.y = Math.PI
            scene.add(card)
            fly(card, spot(side), 0, 900 + side * 250)
            return card
        })
        question.textContent = hand.question
        update()
    }
    function next() {
        if (at === past.length - 1) past.push(deal(chance))
        lay(past[++at])
    }
    function previous() {
        if (at > 0) lay(past[--at])
    }
    const isKept = () => kept.findIndex((k) => sameHand(k, past[at]))
    function keep() {
        const i = isKept()
        if (i < 0) kept.push(past[at])
        else kept.splice(i, 1)
        save()
        update()
    }

    // --- Controls ---
    const panel = (id: string, css: string) => {
        const div = document.createElement('div')
        div.id = id
        div.style.cssText =
            'position:fixed;z-index:10000;border-radius:6px;background:rgba(16,24,38,.88);color:#fff;font:14px/1.5 system-ui;' +
            css
        document.body.append(div)
        return div
    }
    const button = (
        parent: HTMLElement,
        text: string,
        act: () => void,
        hint = '',
    ) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = text
        b.title = hint
        b.style.cssText =
            'margin:3px;padding:5px 12px;border:0;border-radius:4px;background:#24344c;color:#fff;font:inherit;cursor:pointer'
        b.addEventListener('click', () => {
            act()
            b.blur() // so that Space draws, instead of pressing this again
        })
        parent.append(b)
        return b
    }
    const bar = panel(
        'pairings-controls',
        'left:50%;bottom:12px;transform:translateX(-50%);width:max-content;max-width:94vw;padding:8px 12px;text-align:center',
    )
    const question = document.createElement('div')
    question.id = 'pairings-question'
    question.setAttribute('aria-live', 'polite')
    question.style.cssText = 'margin-bottom:5px;font-size:16px'
    bar.append(question)
    const before = button(bar, '← Back', previous, 'Left arrow')
    const draw = button(bar, 'Draw a pair', next, 'Space or right arrow')
    draw.style.background = '#3d5f8a'
    const keeper = button(bar, 'Keep', keep, 'K')
    const mode = button(bar, '', () => {
        chance = !chance
        past.length = at + 1
        next()
    })
    if (!data.pairs.length) mode.style.display = 'none'
    const shelf = button(bar, '', () => {
        list.style.display = list.style.display === 'none' ? 'block' : 'none'
    })
    const list = panel(
        'pairings-kept',
        'display:none;right:12px;top:76px;width:320px;max-width:80vw;max-height:60vh;overflow:auto;padding:10px 14px',
    )

    function update() {
        before.disabled = at <= 0
        before.style.opacity = at <= 0 ? '0.45' : '1'
        const mine = isKept() >= 0
        keeper.textContent = mine ? '★ Kept' : '☆ Keep'
        keeper.setAttribute('aria-pressed', String(mine))
        mode.textContent = chance ? 'Pure chance' : 'Related pairs'
        mode.title = chance
            ? 'Any two cards. Click for pairs that have something in common.'
            : 'Pairs that have something in common. Click for any two cards.'
        shelf.textContent = `Kept: ${kept.length}`
        list.replaceChildren()
        if (!kept.length) list.textContent = 'Pairs you keep are listed here.'
        for (const hand of kept) {
            const row = button(
                list,
                hand.cards.map((c) => c.title).join(' × '),
                () => {
                    past.length = at + 1
                    past.push(hand)
                    next()
                },
            )
            row.style.cssText +=
                'display:block;width:100%;text-align:left;overflow-wrap:anywhere'
        }
        if (kept.length) {
            const copy = button(list, 'Copy all as Markdown', () => {
                const text = asMarkdown(kept, labels)
                const show = () => {
                    const box = document.createElement('textarea')
                    box.value = text
                    box.style.cssText = 'width:100%;height:160px'
                    copy.replaceWith(box)
                    box.select()
                }
                if (!navigator.clipboard) return show()
                navigator.clipboard
                    .writeText(text)
                    .then(() => (copy.textContent = 'Copied'), show)
            })
            copy.style.background = '#3d5f8a'
        }
    }

    window.addEventListener('keydown', (e) => {
        const on = e.target as HTMLElement
        if (
            e.repeat ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey ||
            on?.closest?.('input,textarea,select,button,a')
        )
            return
        if (e.code === 'Space' || e.code === 'ArrowRight') next()
        else if (e.code === 'ArrowLeft') previous()
        else if (e.code === 'KeyK') keep()
        else return
        e.preventDefault()
    })

    // Clicking a deck draws.
    const canvas = renderer.domElement as HTMLCanvasElement
    const ray = new THREE.Raycaster()
    const onDeck = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect()
        ray.setFromCamera(
            new THREE.Vector2(
                ((e.clientX - rect.left) / rect.width) * 2 - 1,
                -((e.clientY - rect.top) / rect.height) * 2 + 1,
            ),
            camera,
        )
        return (
            !ray.intersectObjects(table).length &&
            ray.intersectObjects(decks).length > 0
        )
    }
    let press: { x: number; y: number } | undefined
    canvas.addEventListener('pointerdown', (e) => {
        press = { x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', (e) => {
        canvas.style.cursor = !e.buttons && onDeck(e) ? 'pointer' : ''
    })
    canvas.addEventListener('pointerup', (e) => {
        if (
            press &&
            Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5 &&
            onDeck(e)
        )
            next()
        press = undefined
    })

    camera.fov = 35
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    // Whole cards with a little room, more of it below for the buttons.
    const distance = Math.max(
        (HEIGHT + 2.6) / 2 / half,
        (WIDTH * 2 + GAP + 2) / 2 / half / camera.aspect,
    )
    camera.position.set(0, -0.6, distance)
    camera.updateProjectionMatrix()
    controls?.target?.set(0, -0.6, 0)
    controls?.update?.()
    next()
}

const pairingsDrawing = {
    sceneElements: [],
    drawFuncs: [
        { func: drawPairings, dataSrc: 'ideas_pairings', dataType: 'json' },
    ],
    eventListeners: null,
    animationCallback: () => {},
    data: {},
    sceneConfig: { startPosition: { x: 0, y: 0, z: 40 } },
}

export { pairingsDrawing }
