import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { pieces, rotation, turns, type Pieces } from './model'
import type { CubeController } from './controller'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const axes = [
    new T.Vector3(1, 0, 0),
    new T.Vector3(0, 1, 0),
    new T.Vector3(0, 0, 1),
]
const palette = [
    [0xff383d, 0xff8114],
    [0xf5f7ff, 0xffd51a],
    [0x166fff, 0x02bf78],
]
export class CubeView {
    private groups: T.Group[] = []
    private stickers: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = []
    private pivot = new T.Group()
    private root = new T.Group()
    private labels = new T.Group()
    private active = ''
    private state = pieces()
    // A continuous pick surface lets a drag start on the divider between tiles.
    private surface = new T.Mesh(new T.BoxGeometry(3.08, 3.08, 3.08))
    private ray = new T.Raycaster()
    constructor(
        scene: T.Scene,
        private camera: T.PerspectiveCamera,
        private canvas: HTMLCanvasElement,
    ) {
        scene.add(this.root, this.pivot, this.labels)
        scene.background = new T.Color(0x101722)
        scene.add(new T.HemisphereLight(0xffffff, 0xbfcfff, 2.05))
        const key = new T.DirectionalLight(0xfffaf5, 1.8)
        key.position.set(3, 7, 5)
        scene.add(key)
        const body = new RoundedBoxGeometry(1, 1, 1, 3, 0.09)
        const plastic = new T.MeshStandardMaterial({
            color: 0x14171d,
            roughness: 0.42,
        })
        const sticker = new RoundedBoxGeometry(0.89, 0.89, 0.042, 3, 0.021)
        for (const { home, id } of this.state) {
            const group = new T.Group()
            group.add(new T.Mesh(body, plastic))
            this.groups.push(group)
            this.root.add(group)
            home.forEach((side, i) => {
                if (!side) return
                const normal = axes[i].clone().multiplyScalar(side)
                const tile = new T.Mesh(
                    sticker,
                    new T.MeshStandardMaterial({
                        color: palette[i][side === 1 ? 0 : 1],
                        roughness: 0.36,
                    }),
                )
                tile.quaternion.setFromUnitVectors(axes[2], normal)
                tile.position.copy(normal).multiplyScalar(0.501)
                tile.userData = {
                    id,
                    normal,
                    color: tile.material.color.clone(),
                }
                group.add(tile)
                this.stickers.push(tile)
            })
        }
        for (const face of 'URFDLB') {
            const [axis, side] = turns[face]
            const c = document.createElement('canvas')
            c.width = c.height = 128
            const ctx = c.getContext('2d')!
            ctx.fillStyle = '#111827df'
            ctx.beginPath()
            ctx.arc(64, 64, 59, 0, 2 * Math.PI)
            ctx.fill()
            ctx.fillStyle = 'white'
            ctx.font = 'bold 78px system-ui'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(face, 64, 61)
            const sprite = new T.Sprite(
                new T.SpriteMaterial({
                    map: new T.CanvasTexture(c),
                    depthTest: false,
                    depthWrite: false,
                    toneMapped: false,
                }),
            )
            sprite.position.copy(axes[axis]).multiplyScalar(side! * 1.61)
            sprite.scale.setScalar(0.48)
            sprite.renderOrder = 10
            this.labels.add(sprite)
        }
        this.labels.visible = false
    }
    highlightLayer(move?: string) {
        const turn = move ? rotation(move) : null
        for (const tile of this.stickers) {
            tile.material.color.copy(tile.userData.color)
            tile.material.emissive.setHex(0)
            const piece = this.state[tile.userData.id]
            if (
                turn &&
                turn.layer !== null &&
                piece.pos[turn.axis] !== turn.layer
            ) {
                tile.material.color.multiplyScalar(0.36)
            }
        }
    }
    toggleLabels() {
        return (this.labels.visible = !this.labels.visible)
    }
    sync(state: Pieces) {
        this.state = state
        this.active = ''
        this.pivot.rotation.set(0, 0, 0)
        for (const { id, pos, basis } of state) {
            const g = this.groups[id]
            if (g.parent !== this.root) this.root.add(g)
            g.position.fromArray(pos).multiplyScalar(1.018)
            const [x, y, z] = basis.map((v) => new T.Vector3(...v))
            g.quaternion.setFromRotationMatrix(
                new T.Matrix4().makeBasis(x, y, z),
            )
        }
        this.root.updateMatrixWorld(true)
    }
    preview(move: string, angle: number) {
        const { axis, layer } = rotation(move)
        if (!this.active) {
            this.active = move
            for (const part of this.state) {
                if (layer === null || part.pos[axis] === layer)
                    this.pivot.add(this.groups[part.id])
            }
        }
        this.pivot.setRotationFromAxisAngle(axes[axis], angle)
    }
    private pick(event: MouseEvent) {
        const rect = this.canvas.getBoundingClientRect()
        this.ray.setFromCamera(
            new T.Vector2(
                (2 * (event.clientX - rect.left)) / rect.width - 1,
                1 - (2 * (event.clientY - rect.top)) / rect.height,
            ),
            this.camera,
        )
        const hit = this.ray.intersectObject(this.surface, false)[0]
        if (!hit?.face) return
        const normal = hit.face.normal
        const cell = hit.point
            .clone()
            .divideScalar(1.018)
            .round()
            .clampScalar(-1, 1)
        const id = this.state.find((piece) =>
            cell.equals(new T.Vector3(...piece.pos)),
        )?.id
        const object = this.stickers.find(
            (tile) =>
                tile.userData.id === id &&
                tile.userData.normal
                    .clone()
                    .transformDirection(tile.matrixWorld)
                    .dot(normal) > 0.99,
        )
        if (object) return { object, point: hit.point, normal }
    }
    private project(p: T.Vector3) {
        const v = p.clone().project(this.camera)
        return new T.Vector2(
            (v.x * this.canvas.clientWidth) / 2,
            (-v.y * this.canvas.clientHeight) / 2,
        )
    }
    bind(cube: CubeController, controls: OrbitControls) {
        const canvas = this.canvas
        controls.mouseButtons.RIGHT = T.MOUSE.ROTATE
        controls.enablePan = false
        controls.minDistance = 4.6
        controls.maxDistance = 20
        controls.saveState()
        // A billboard can intersect a tilted face. Draw labels above the cube
        // and cull the ones whose face points away from the camera.
        const updateLabels = () => {
            for (const label of this.labels.children) {
                const center = label.position
                label.visible =
                    center.dot(this.camera.position) > center.lengthSq()
            }
        }
        controls.addEventListener('change', updateLabels)
        updateLabels()
        canvas.addEventListener('dblclick', (e) => {
            if (e.target === canvas && !this.pick(e)) {
                const zoom = this.camera.zoom
                controls.reset()
                this.camera.zoom = zoom
                this.camera.updateProjectionMatrix()
            }
        })
        let hover: (typeof this.stickers)[number] | undefined
        let drag:
            | {
                  pointer: number
                  start: T.Vector2
                  options: { dir: T.Vector2; move: string; scale: number }[]
                  chosen?: number
                  angle: number
              }
            | undefined
        const clear = () => {
            hover?.material.emissive.setHex(0)
            hover = undefined
            canvas.style.cursor = 'grab'
        }
        canvas.addEventListener(
            'pointerdown',
            (e) => {
                if (drag) {
                    e.stopImmediatePropagation()
                    return
                }
                if (e.button !== 0 || cube.busy || cube.guided) return
                const hit = this.pick(e)
                if (!hit) return
                e.stopImmediatePropagation()
                clear()
                canvas.setPointerCapture(e.pointerId)
                controls.enabled = false
                const tile = hit.object
                const n = hit.normal
                const pos = this.state[tile.userData.id].pos
                // Compare the two possible tangent directions in screen space.
                const options = axes
                    .map((axis, i) => {
                        if (Math.abs(n.dot(axis)) > 0.5) return null
                        const tangent = axis.clone().cross(n)
                        const dir = this.project(
                            hit.point.clone().add(tangent),
                        ).sub(this.project(hit.point))
                        const move = Object.keys(turns).find(
                            (k) => turns[k][0] === i && turns[k][1] === pos[i],
                        )!
                        const scale = Math.max(48, dir.length() * 1.65)
                        return { move, dir: dir.normalize(), scale }
                    })
                    .filter((x): x is NonNullable<typeof x> => !!x)
                drag = {
                    pointer: e.pointerId,
                    start: new T.Vector2(e.clientX, e.clientY),
                    options,
                    angle: 0,
                }
                canvas.style.cursor = 'grabbing'
            },
            true,
        )
        canvas.addEventListener('pointermove', (e) => {
            if (!drag) {
                clear()
                if (
                    !cube.guided &&
                    !cube.busy &&
                    !e.buttons &&
                    e.pointerType === 'mouse'
                ) {
                    hover = this.pick(e)?.object
                    if (hover) {
                        hover.material.emissive.setHex(0x404040)
                        canvas.style.cursor = 'pointer'
                    }
                }
                return
            }
            if (e.pointerId !== drag.pointer) return
            const delta = new T.Vector2(e.clientX, e.clientY).sub(drag.start)
            if (drag.chosen === undefined) {
                if (delta.length() < 7) return
                const [a, b] = drag.options.map((opt) =>
                    Math.abs(delta.dot(opt.dir)),
                )
                drag.chosen = a >= b ? 0 : 1
            }
            const opt = drag.options[drag.chosen]
            drag.angle = T.MathUtils.clamp(
                delta.dot(opt.dir) / opt.scale,
                -Math.PI,
                Math.PI,
            )
            this.preview(opt.move, drag.angle)
        })
        canvas.addEventListener('pointerleave', clear)
        const end = (e: PointerEvent) => {
            if (!drag || drag.pointer !== e.pointerId) return
            const { angle, chosen, options } = drag
            drag = undefined
            controls.enabled = true
            clear()
            if (chosen === undefined) return
            const { move } = options[chosen]
            const count = Math.round(Math.abs(angle) / (Math.PI / 2))
            if (e.type !== 'pointerup' || !count) {
                cube.cancelDrag(move, angle)
                return
            }
            const token =
                move +
                (count === 2
                    ? '2'
                    : Math.sign(angle) === turns[move][2]
                      ? ''
                      : "'")
            void cube.move(token, angle)
        }
        for (const name of [
            'pointerup',
            'pointercancel',
            'lostpointercapture',
        ] as const)
            canvas.addEventListener(name, end)
    }
}
