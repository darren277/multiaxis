import * as T from 'three'
import { SQUARES, type Square, type Move } from 'chess.js'
import { pieceFactory } from './pieces'
import type { ChessGame } from './game'

export function point(s: Square) {
    return new T.Vector3(s.charCodeAt(0) - 100.5, 0, 4.5 - Number(s[1]))
}
export function squareAt(x: number, z: number): Square | undefined {
    if (x < -4 || x >= 4 || z < -4 || z >= 4) return
    return ('abcdefgh'[Math.floor(x + 4)] + (8 - Math.floor(z + 4))) as Square
}

function coordinates() {
    const c = document.createElement('canvas')
    c.width = c.height = 1024
    const ctx = c.getContext('2d')!
    ctx.translate(512, 512)
    ctx.fillStyle = '#ffe1ab'
    ctx.font = 'bold 24px system-ui'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const unit = 1024 / 8.8
    for (let side = 0; side < 2; side++) {
        for (let i = 0; i < 8; i++) {
            const x = (i - 3.5) * unit
            ctx.fillText('abcdefgh'[side ? 7 - i : i], x, 4.18 * unit)
            ctx.fillText(String(side ? i + 1 : 8 - i), -4.18 * unit, x)
        }
        ctx.rotate(Math.PI)
    }
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    const mesh = new T.Mesh(
        new T.PlaneGeometry(8.8, 8.8),
        new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    )
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = 0.002
    return mesh
}

export function drawChessBoard(scene: T.Scene) {
    const squares = new Map<
        Square,
        T.Mesh<T.BoxGeometry, T.MeshStandardMaterial>
    >()
    const box = new T.BoxGeometry(1, 0.13, 1)
    for (const s of SQUARES) {
        const p = point(s)
        const light = (p.x + p.z) % 2 !== 0
        const tile = new T.Mesh(
            box,
            new T.MeshStandardMaterial({
                color: light ? 0xe1cda6 : 0x577c78,
                roughness: 0.77,
            }),
        )
        tile.userData.baseColor = tile.material.color.clone()
        tile.position.copy(p)
        tile.position.y = -0.065
        scene.add(tile)
        squares.set(s, tile)
    }
    for (const [size, height, y, color] of [
        [8.84, 0.22, -0.24, 0x3e271e],
        [8.8, 0.035, -0.36, 0xc69759],
        [8.74, 0.08, -0.41, 0x201817],
    ]) {
        const frame = new T.Mesh(
            new T.BoxGeometry(size, height, size),
            new T.MeshStandardMaterial({ color }),
        )
        frame.position.y = y
        scene.add(frame)
    }
    const rim = new T.Mesh(
        new T.BoxGeometry(8.8, 0.12, 8.8),
        new T.MeshStandardMaterial({ color: 0x53382b }),
    )
    rim.position.y = -0.07
    scene.add(rim, coordinates())
    return squares
}

export function chessView(
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    game: ChessGame,
) {
    scene.background = new T.Color(0x101822)
    const key = new T.DirectionalLight(0xfff2de, 2.15)
    key.position.set(-5, 10, 5)
    const rim = new T.DirectionalLight(0xdbeaff, 2.5)
    rim.position.set(3, 4, -8)
    scene.add(key, rim, new T.HemisphereLight(0xfffaff, 0x9db0d2, 1.45))
    const squares = drawChessBoard(scene)
    const make = pieceFactory()
    const men = new T.Group()
    const markers = new T.Group()
    scene.add(men, markers)
    const disc = new T.CircleGeometry(0.147, 28)
    const ring = new T.RingGeometry(0.4, 0.474, 40)
    const dot = new T.MeshBasicMaterial({ color: 0x11443d })
    const capture = new T.MeshBasicMaterial({ color: 0xce4827 })
    const shade = new T.MeshBasicMaterial({
        color: 0x000000,
        opacity: 0.24,
        transparent: true,
        depthWrite: false,
    })
    const shadow = new T.CircleGeometry(0.39, 32)
    const ray = new T.Raycaster(),
        plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
    let flights: { piece: T.Object3D; start: T.Vector3; end: T.Vector3 }[] = []
    let started = 0
    function pick(e: PointerEvent, ground = false) {
        const rect = canvas.getBoundingClientRect()
        ray.setFromCamera(
            new T.Vector2(
                ((e.clientX - rect.left) / rect.width) * 2 - 1,
                1 - ((e.clientY - rect.top) / rect.height) * 2,
            ),
            camera,
        )
        const pos = ray.ray.intersectPlane(plane, new T.Vector3())
        const base = pos ? squareAt(pos.x, pos.z) : undefined
        if (!ground) {
            const hit = ray.intersectObjects(men.children, true)[0]
            if (hit) return hit.object.userData.square as Square
        }
        return base
    }
    function refresh(move?: Move) {
        flights = []
        men.clear()
        markers.clear()
        const last = game.moves[game.moves.length - 1]
        for (const [s, tile] of squares) {
            tile.material.color.copy(tile.userData.baseColor)
            if (game.selected === s) tile.material.color.setHex(0xffa52a)
            else if (last && (last.from === s || last.to === s))
                tile.material.color.setHex(0xabbb52)
            const piece = game.chess.get(s)
            if (!piece) continue
            if (
                piece.type === 'k' &&
                piece.color === game.chess.turn() &&
                game.chess.isCheck()
            )
                tile.material.color.setHex(0xe64636)
            const model = make(piece)
            const contact = new T.Mesh(shadow, shade)
            contact.position.y = 0.006
            contact.rotation.x = -Math.PI / 2
            if (piece.type === 'p') contact.scale.setScalar(0.84)
            model.add(contact)
            model.traverse((obj) => (obj.userData.square = s))
            men.add(model)
            model.position.copy(point(s))
            let from = move?.to === s ? move.from : undefined
            if (move?.isKingsideCastle() && s === 'f' + move.to[1])
                from = ('h' + s[1]) as Square
            if (move?.isQueensideCastle() && s === 'd' + move.to[1])
                from = ('a' + s[1]) as Square
            if (from) {
                flights.push({
                    piece: model,
                    start: point(from),
                    end: point(s),
                })
                model.position.copy(point(from))
            }
        }
        started = performance.now()
        for (const to of new Set(game.targets.map((m) => m.to))) {
            const target = game.targets.find((m) => m.to === to)!
            const isCapture = !!target.captured
            const mark = new T.Mesh(
                isCapture ? ring : disc,
                isCapture ? capture : dot,
            )
            mark.rotation.x = -Math.PI / 2
            mark.position.copy(point(to))
            mark.position.y = 0.012
            markers.add(mark)
        }
    }
    function tick() {
        if (!flights.length) return
        const t = Math.min(1, (performance.now() - started) / 240)
        for (const { piece, start, end } of flights) {
            piece.position.lerpVectors(start, end, t * t * (3 - 2 * t))
            piece.position.y = 0.4 * Math.sin(t * Math.PI)
        }
        if (t === 1) flights = []
    }
    function drag(from: Square, e: PointerEvent) {
        pick(e, true)
        const target = men.children.find((m) => m.userData.square === from)
        if (target && ray.ray.intersectPlane(plane, target.position))
            target.position.y = 0.24
    }
    return { pick, refresh, tick, drag }
}
