import { PhysicsConfig } from './collisionManager'
import type { ThreeJSDrawing } from '../types'
import { instantiateCollision } from './instantiateCollision'

export function enableWalking(drawing: ThreeJSDrawing) {
    const { controls, renderer, collision } = drawing.data
    if (typeof controls?.lock !== 'function') return

    const canvas = renderer.domElement
    const start = document.createElement('button')
    start.type = 'button'
    start.textContent = 'Start walking · WASD'
    start.style.cssText =
        'position:absolute;bottom:24px;left:50%;transform:translateX(-50%);z-index:10;padding:10px 16px;background:#172134;color:white;border:1px solid white;border-radius:6px;cursor:pointer'
    canvas.parentElement.appendChild(start)

    function pause() {
        drawing.data.keyboardWalking = false
        for (const code of Object.keys(collision.keyManager.keys)) {
            collision.keyManager.setKeyState(code, false)
        }
        start.hidden = false
        start.textContent = 'Resume walking · WASD'
    }

    start.addEventListener('click', (event) => {
        event.stopPropagation()
        start.blur()
        controls.lock()
    })
    controls.addEventListener('lock', () => {
        start.hidden = true
    })
    controls.addEventListener('unlock', pause)
    window.addEventListener('blur', pause)
    document.addEventListener('pointerlockerror', () => {
        start.textContent =
            'Mouse unavailable · WASD to walk · Shift + arrows to turn'
    })

    // Keyboard navigation also works in browsers that deny pointer lock.
    document.addEventListener('keydown', (event) => {
        if (
            controls.isLocked ||
            event.repeat ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
        )
            return
        if (event.target !== document.body && event.target !== canvas) return
        if (event.code === 'Escape') pause()
        if (
            [
                'KeyW',
                'KeyA',
                'KeyS',
                'KeyD',
                'ArrowUp',
                'ArrowDown',
                'ArrowLeft',
                'ArrowRight',
            ].includes(event.code)
        ) {
            drawing.data.keyboardWalking = true
            start.hidden = true
        }
    })
}

export function walkingActive(drawing: ThreeJSDrawing): boolean {
    return Boolean(
        drawing.data.controls?.isLocked || drawing.data.keyboardWalking,
    )
}

// Town and Farm use static terrain and need no moving-platform updates.
export function setupOutdoorWalking(drawing: ThreeJSDrawing, startZ: number) {
    const { controls, camera } = drawing.data
    if (typeof controls?.lock !== 'function') return
    // Both outdoor floors sit at y = 0, including the fallback plane.
    instantiateCollision(drawing, 0)
    camera.position.set(0, PhysicsConfig.PLAYER_SIZE, startZ)
    camera.lookAt(0, PhysicsConfig.PLAYER_SIZE, 0)
    enableWalking(drawing)
}

export function updateOutdoorWalking(drawing: ThreeJSDrawing) {
    if (!walkingActive(drawing)) return
    drawing.data.collision.update(drawing.data.controls)
}
