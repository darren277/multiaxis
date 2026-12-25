import type * as T from 'three'
import type { Move, Square } from 'chess.js'
import type { ThreeJSDrawing } from '../types'
import { ChessGame, names, promotions } from './chess/game'
import { chessView } from './chess/board'
import { styles } from './chess/styles'
export { drawChessBoard } from './chess/board'

function drawChess(scene: T.Scene, drawing: ThreeJSDrawing) {
    const { renderer, camera, controls } = drawing.data
    const canvas: HTMLCanvasElement = renderer.domElement
    const host = canvas.parentElement!
    const game = new ChessGame()
    const view = chessView(scene, camera, canvas, game)
    drawing.data.game = game
    drawing.data.tickChess = view.tick
    controls.enablePan = false
    controls.minDistance = 8
    controls.maxDistance = 32
    controls.maxPolarAngle = Math.PI * 0.43
    const ui = document.createElement('section')
    ui.className = 'chess-ui'
    ui.innerHTML = `<style>${styles}</style>
    <div class="chess-top">
        <strong role="status"></strong>
        <button data-id="flip">Flip</button><button data-id="home">Home</button>
        <button data-id="reset">New game</button>
    </div>
    <div class="chess-panel">
        <div class="chess-log" aria-label="Moves"></div>
        <form>
            <button type="button" data-id="undo">Undo</button>
            <button type="button" data-id="redo">Redo</button>
            <input aria-label="Chess move" placeholder="e4 or Nf3" autocomplete="off" spellcheck="false" maxlength="16">
            <button class="primary">Move</button>
            <button type="button" data-id="export" title="Copy game as PGN">Copy PGN</button>
        </form>
        <div class="chess-hint" aria-live="polite"></div>
    </div>
    <dialog aria-label="Promote pawn"><h3>Promote pawn</h3>
        ${promotions.map((type) => '<button data-id="' + type + '">' + names[type] + '</button>').join(' ')}
        <button data-id="cancel">Cancel</button>
    </dialog>`
    host.append(ui)
    const button = (id: string) =>
        ui.querySelector<HTMLButtonElement>('[data-id="' + id + '"]')!
    const status = ui.querySelector('strong')!,
        hint = ui.querySelector<HTMLElement>('.chess-hint')!
    const input = ui.querySelector('input')!,
        log = ui.querySelector<HTMLElement>('.chess-log')!
    const dialog = ui.querySelector('dialog')!
    const top = ui.querySelector<HTMLElement>('.chess-top')!,
        panel = ui.querySelector<HTMLElement>('.chess-panel')!
    function layout() {
        const w = host.clientWidth,
            h = host.clientHeight
        if (!w || !h) return
        if (canvas.clientWidth !== w || canvas.clientHeight !== h)
            renderer.setSize(w, h)
        const maxHeight = h - top.offsetHeight - panel.offsetHeight - 38
        const size = Math.max(120, Math.min(w * 0.97, maxHeight))
        camera.zoom = (2.27 * size) / h
        camera.setViewOffset(
            w,
            h,
            0,
            (panel.offsetHeight - top.offsetHeight) / 2,
            w,
            h,
        )
        camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(layout)
    for (const el of [host, panel, top]) observer.observe(el)
    window.addEventListener('resize', layout)
    layout()
    function refresh(move?: Move) {
        view.refresh(move)
        status.textContent = game.status
        status.className = game.chess.turn()
        button('undo').disabled = !game.moves.length
        button('redo').disabled = !game.future.length
        input.disabled = game.chess.isGameOver()
        ui.querySelector<HTMLButtonElement>('.primary')!.disabled =
            input.disabled
        const s = game.selected
        hint.textContent =
            game.message ||
            (input.disabled
                ? 'Game over. Undo a move or start a new game.'
                : s
                  ? names[game.chess.get(s)!.type] +
                    ' on ' +
                    s +
                    ' · Choose a dot to move or a ring to capture.'
                  : 'Select a piece or drag it to move. Drag the background to orbit.')
        log.textContent =
            game.moves
                .map((m, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + m.san)
                .join('   ') || 'Local game  ·  Two players'
        log.scrollLeft = log.scrollWidth
        if (game.promotion && !dialog.open) dialog.showModal()
        else if (!game.promotion && dialog.open) dialog.close()
    }
    const clear = () => {
        game.clear()
        refresh()
    }
    button('cancel').onclick = clear
    dialog.oncancel = clear
    for (const piece of promotions)
        button(piece).onclick = () => refresh(game.promote(piece))
    button('undo').onclick = () => {
        game.undo()
        refresh()
    }
    button('redo').onclick = () => refresh(game.redo())
    button('reset').onclick = () => {
        if (
            game.moves.length &&
            !game.chess.isGameOver() &&
            !confirm('Start a new game and clear this move list?')
        )
            return
        game.reset()
        input.value = ''
        refresh()
    }
    button('home').onclick = () => {
        controls.reset()
        layout()
    }
    button('flip').onclick = () => {
        camera.position.x *= -1
        camera.position.z *= -1
        controls.update()
    }
    button('export').onclick = async () => {
        const text = game.pgn()
        try {
            await navigator.clipboard.writeText(text)
            hint.textContent = 'Game copied as PGN.'
        } catch {
            window.prompt('Copy game as PGN', text)
        }
    }
    ui.querySelector('form')!.onsubmit = (e) => {
        e.preventDefault()
        const move = game.play(input.value)
        if (move) input.value = ''
        refresh(move)
        if (!input.disabled) input.focus()
    }
    let press:
        | {
              id: number
              at: Square
              x: number
              y: number
              selected: boolean
              own: boolean
              dragging: boolean
          }
        | undefined
    canvas.addEventListener(
        'pointerdown',
        (e) => {
            if (press) {
                e.stopImmediatePropagation()
                return
            }
            if (e.button !== 0 || game.chess.isGameOver()) return
            const at = view.pick(e)
            if (!at) {
                if (game.selected) clear()
                return
            }
            const own = game.chess.get(at)?.color === game.chess.turn()
            if (!own && !game.selected) return
            e.stopImmediatePropagation()
            canvas.setPointerCapture(e.pointerId)
            controls.enabled = false
            press = {
                id: e.pointerId,
                at,
                x: e.clientX,
                y: e.clientY,
                own,
                selected: game.selected === at,
                dragging: false,
            }
            if (own) {
                game.select(at)
                refresh()
            }
        },
        true,
    )
    canvas.addEventListener('pointermove', (e) => {
        if (!press || press.id !== e.pointerId) return
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6)
            press.dragging = true
        if (press.dragging && press.own) view.drag(press.at, e)
    })
    function release(e: PointerEvent) {
        if (!press || e.pointerId !== press.id) return
        const p = press
        press = undefined
        controls.enabled = true
        if (e.type !== 'pointerup') {
            clear()
            return
        }
        const target = p.dragging ? view.pick(e, true) : p.at
        if (!target) {
            clear()
            return
        }
        if (p.own && target === p.at) {
            if (p.selected && !p.dragging) game.clear()
            refresh()
        } else refresh(game.destination(target))
    }
    for (const type of [
        'pointerup',
        'pointercancel',
        'lostpointercapture',
    ] as const)
        canvas.addEventListener(type, release)
    window.addEventListener('keydown', (e) => {
        if (
            dialog.open ||
            press ||
            e.target instanceof HTMLInputElement ||
            e.target instanceof HTMLSelectElement
        )
            return
        if (e.key === 'Escape') clear()
        if (!(e.ctrlKey || e.metaKey)) return
        const k = e.key.toLowerCase()
        if (k !== 'z' && k !== 'y') return
        e.preventDefault()
        button(k === 'y' || e.shiftKey ? 'redo' : 'undo').click()
    })
    refresh()
}

export const chessDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawChess, dataSrc: null }],
    sceneConfig: {
        startPosition: { x: 0, y: 13.5, z: 8 },
        lookAt: { x: 0, y: 0, z: 0 },
    },
    animationCallback(
        _renderer: T.WebGLRenderer,
        _timestamp: number,
        drawing: ThreeJSDrawing,
    ) {
        drawing.data.tickChess()
    },
    data: {},
}
