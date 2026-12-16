import * as THREE from 'three'

// Adapted from Fjodor van Veen's 2016 Asimov Institute chart.
// Each string is a vertical layer, ordered from top to bottom.
const cells: Record<string, [string, string, string?]> = {
    i: ['Input', '#ffcd00'],
    b: ['Backfed input', '#ffcd00', 'ring'],
    n: ['Noisy input', '#ffcd00', 'triangle'],
    h: ['Hidden', '#75cf00'],
    p: ['Probabilistic hidden', '#75cf00', 'ring'],
    s: ['Spiking hidden', '#75cf00', 'triangle'],
    o: ['Output', '#ff7400'],
    m: ['Matched output', '#ff7400', 'ring'],
    r: ['Recurrent', '#009cff'],
    l: ['Memory', '#009cff', 'ring'],
    g: ['Gated memory', '#009cff', 'triangle'],
    k: ['Kernel', '#ff9ff7'],
    c: ['Convolution or pool', '#ff9ff7', 'ring'],
}
type Pattern = [string, ...string[]]
export const patterns: Record<string, Pattern> = {
    P: ['Perceptron', 'ii', 'o'],
    FF: ['Feed Forward', 'ii', 'hh', 'o'],
    RBF: ['Radial Basis Network', 'ii', 'hh', 'o'],
    DFF: ['Deep Feed Forward', 'iii', 'hhhh', 'hhhh', 'oo'],
    RNN: ['Recurrent Neural Network', 'iii', 'rrr', 'rrr', 'ooo'],
    LSTM: ['Long / Short Term Memory', 'iii', 'lll', 'lll', 'ooo'],
    GRU: ['Gated Recurrent Unit', 'iii', 'ggg', 'ggg', 'ooo'],
    AE: ['Auto Encoder', 'iiii', 'hh', 'mmmm'],
    VAE: ['Variational AE', 'iiii', 'pppp', 'mmmm'],
    DAE: ['Denoising AE', 'nnnn', 'hhhh', 'mmmm'],
    SAE: ['Sparse AE', 'ii', 'hhhh', 'mm'],
    MC: ['Markov Chain', 'pppppppp'],
    HN: ['Hopfield Network', 'bbbbbbbb'],
    BM: ['Boltzmann Machine', 'pppppbbb'],
    RBM: ['Restricted BM', 'bbb', 'pppp'],
    DBN: [
        'Deep Belief Network',
        'bbbb',
        'pp',
        'hhhh',
        'pp',
        'hhhh',
        'pp',
        'mmmm',
    ],
    DCN: [
        'Deep Convolutional Network',
        'iiiii',
        'kkkkk',
        'cccc',
        'ccc',
        'cc',
        'hhhh',
        'hhhh',
        'ooo',
    ],
    DN: ['Deconvolutional Network', 'ii', 'ccc', 'cccc', 'kkkkk', 'ooooo'],
    DCIGN: [
        'Deep Convolutional Inverse Graphics Network',
        'iiiii',
        'kkkkk',
        'cccc',
        'ccc',
        'ppp',
        'ccc',
        'cccc',
        'kkkkk',
        'ooooo',
    ],
    GAN: [
        'Generative Adversarial Network',
        'bbb',
        'hhh',
        'hhh',
        'mmm',
        'hhh',
        'hhh',
        'mm',
    ],
    LSM: ['Liquid State Machine', 'iii', 'ssss', 'ssss', 'ssss', 'oo'],
    ELM: ['Extreme Learning Machine', 'iii', 'hhhh', 'hhhh', 'hhhh', 'oo'],
    ESN: ['Echo State Network', 'iii', 'rrrr', 'rrrr', 'rrrr', 'oo'],
    DRN: [
        'Deep Residual Network',
        'ii',
        'hh',
        'hh',
        'hh',
        'hh',
        'hh',
        'hh',
        'hh',
        'oo',
    ],
    KN: ['Kohonen Network', 'ii', 'hhh', 'hhh', 'hhh'],
    SVM: ['Support Vector Machine', 'iii', 'hhh', 'hhh', 'o'],
    NTM: ['Neural Turing Machine', 'iii', 'hh', 'hh', 'hhh', 'o'],
}
type Point = { x: number; y: number; type: string }
const sphere = new THREE.SphereGeometry(1, 40, 28)
const link = new THREE.CylinderGeometry(0.014, 0.014, 1, 8)
const axis = new THREE.Vector3(0, 1, 0)
const wire = new THREE.MeshStandardMaterial({
    color: 0xbcd6ee,
    roughness: 0.48,
})
const ink = new THREE.MeshBasicMaterial({ color: 0x102238 })
const finishes = Object.fromEntries(
    Object.entries(cells).map(([key, [, color]]) => [
        key,
        new THREE.MeshStandardMaterial({
            color,
            roughness: 0.32,
            metalness: 0.06,
        }),
    ]),
)

export function lightNetworks(scene: THREE.Scene) {
    scene.background = new THREE.Color(0x0c1524)
    const key = new THREE.DirectionalLight(0xfff6e9, 2.4)
    key.position.set(-4, 6, 5)
    const rim = new THREE.DirectionalLight(0xb9ddff, 2)
    rim.position.set(4, 2, -5)
    scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0x839bc0, 1.15))
}

export function networkSlide(id: string, number: number) {
    const [title, ...layers] = patterns[id]
    const model = new THREE.Group()
    model.name = title + ' (' + id + ')'
    const circular = layers.length === 1
    const step = Math.min(
        id === 'NTM' ? 116 : 132,
        860 / (layers.length - 1),
        370 / (Math.max(...layers.map((l) => l.length)) - 1),
    )
    const radius = circular ? 31 : step * 0.305
    const columns = layers.map((layer, x) =>
        Array.from(layer, (type, y) => {
            const angle = (y * Math.PI) / 4
            return {
                type,
                x: circular
                    ? 512 + 180 * Math.sin(angle)
                    : 512 + step * (x - (layers.length - 1) / 2),
                y: circular
                    ? 321 - 180 * Math.cos(angle)
                    : 321 +
                      step * (y - (layer.length - 1) / 2) -
                      (id === 'NTM' ? 52 : 0),
            }
        }),
    )
    const point = (a: Point) =>
        new THREE.Vector3((a.x - 512) / 132, (321 - a.y) / 132, 0)
    function line(a: Point, b: Point) {
        const start = point(a),
            end = point(b)
        const direction = end.clone().sub(start)
        const edge = new THREE.Mesh(link, wire)
        edge.position.lerpVectors(start, end, 0.5)
        edge.scale.y = direction.length()
        edge.quaternion.setFromUnitVectors(axis, direction.normalize())
        model.add(edge)
    }
    function cell(a: Point) {
        const node = new THREE.Mesh(sphere, finishes[a.type])
        node.position.copy(point(a))
        node.scale.setScalar((radius / 132) * 0.77)
        node.name = cells[a.type][0]
        model.add(node)
        const mark = cells[a.type][2]
        if (mark) {
            const geometry = new THREE.TorusGeometry(
                0.58,
                0.053,
                8,
                mark === 'ring' ? 40 : 3,
            )
            for (const side of [-1, 1]) {
                const badge = new THREE.Mesh(geometry, ink)
                badge.rotation.z = Math.PI / 2
                badge.position.z = side * (mark === 'ring' ? 0.82 : 0.96)
                node.add(badge)
            }
        }
    }
    const nodes = columns.flat()
    if (circular)
        nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => line(a, b)))
    else if (['ESN', 'LSM', 'ELM'].includes(id)) {
        // Irregular connections shared by the three reservoir illustrations.
        const links = [
            [0, 4],
            [0, 3],
            [1, 3],
            [1, 5],
            [1, 11],
            [2, 8],
            [2, 10],
            [3, 7],
            [3, 8],
            [4, 13],
            [4, 10],
            [5, 10],
            [6, 10],
            [6, 9],
            [7, 13],
            [8, 12],
            [9, 10],
            [10, 14],
            [11, 15],
            [12, 15],
            [13, 15],
            [13, 16],
            [14, 16],
        ]
        links.forEach(([a, b]) => line(nodes[a], nodes[b]))
    } else {
        columns.forEach((col, x) =>
            col.forEach((a, i) => {
                const next =
                    id === 'KN'
                        ? x === 0
                            ? nodes.slice(2)
                            : []
                        : columns[x + 1] || []
                next.forEach((b) => {
                    if (
                        ['k', 'c'].includes(a.type) ||
                        b.type === 'k' ||
                        b.type === 'c'
                    ) {
                        if (
                            !['h', 'p'].includes(b.type) &&
                            a.type !== 'p' &&
                            Math.abs(a.y - b.y) > step * 1.01
                        )
                            return
                    }
                    line(a, b)
                })
                if (['RNN', 'LSTM', 'GRU'].includes(id) && x > 0 && x < 3) {
                    const loop = new THREE.Mesh(
                        new THREE.TorusGeometry(0.135, 0.014, 8, 32),
                        wire,
                    )
                    loop.position.copy(point(a))
                    loop.position.y += 0.265
                    model.add(loop)
                    if (i) line(a, col[i - 1])
                }
                if (id === 'DRN' && i === 0 && [1, 3, 5].includes(x)) {
                    const start = point(a),
                        end = point(columns[x + 2][0])
                    const peak = start
                        .clone()
                        .lerp(end, 0.5)
                        .add(new THREE.Vector3(0, 1, 0.45))
                    model.add(
                        new THREE.Mesh(
                            new THREE.TubeGeometry(
                                new THREE.QuadraticBezierCurve3(
                                    start,
                                    peak,
                                    end,
                                ),
                                32,
                                0.015,
                                8,
                            ),
                            wire,
                        ),
                    )
                }
            }),
        )
        if (id === 'NTM') {
            for (let i = -1; i <= 1; i++) {
                const memory = {
                    x: columns[3][0].x + step * i,
                    y: 269 + 2 * step,
                    type: 'l',
                }
                columns[3].forEach((a) => line(a, memory))
                nodes.push(memory)
            }
        }
    }
    nodes.forEach(cell)
    model.userData.legend = [...new Set(nodes.map((n) => n.type))].map(
        (type) => cells[type],
    )
    // Overview labels belong to the layout, outside the model's orbit bounds.
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.font = '600 54px system-ui'
    ctx.fillStyle = '#eef6ff'
    ctx.textAlign = 'center'
    ctx.fillText(number + '   ' + model.name, 512, 66, 1000)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map }))
    label.scale.set(5.4, 0.51, 1)
    model.userData.overviewLabel = label
    return model
}
