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
export function networkSlide(id: string, number: number) {
    const [title, ...layers] = patterns[id]
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 640
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 1024, 640)
    const ink = '#102238'
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.font = 'bold 44px system-ui'
    ctx.fillText(number + '   ' + title + ' (' + id + ')', 512, 66, 950)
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
    ctx.strokeStyle = ink
    ctx.lineWidth = 3
    function line(a: Point, b: Point) {
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
    }
    function circle(x: number, y: number, r: number) {
        ctx.beginPath()
        ctx.arc(x, y, r, 0, 2 * Math.PI)
    }
    function cell({ x, y, type }: Point, r: number) {
        const [, color, mark] = cells[type]
        ctx.fillStyle = color
        circle(x, y, r)
        ctx.fill()
        if (mark === 'ring') {
            circle(x, y, r * 0.61)
            ctx.stroke()
        }
        if (mark === 'triangle') {
            ctx.beginPath()
            ctx.moveTo(x, y - r * 0.68)
            ctx.lineTo(x + r * 0.62, y + r * 0.46)
            ctx.lineTo(x - r * 0.62, y + r * 0.46)
            ctx.closePath()
            ctx.stroke()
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
                    circle(a.x, a.y - radius * 1.13, radius * 0.51)
                    ctx.stroke()
                    if (i) line(a, col[i - 1])
                }
                if (id === 'DRN' && i === 0 && [1, 3, 5].includes(x)) {
                    ctx.beginPath()
                    ctx.moveTo(a.x, a.y)
                    ctx.quadraticCurveTo(
                        a.x + step,
                        a.y - step,
                        a.x + 2 * step,
                        a.y,
                    )
                    ctx.stroke()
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
    nodes.forEach((a) => cell(a, radius))
    const types = [...new Set(nodes.map((n) => n.type))]
    ctx.font = '24px system-ui'
    ctx.textAlign = 'left'
    types.forEach((type, i) => {
        const width = 984 / types.length,
            x = 20 + width * i
        cell({ type, x: x + 16, y: 572 }, 14)
        ctx.fillStyle = ink
        ctx.fillText(cells[type][0], x + 42, 580, width - 48)
    })
    ctx.textAlign = 'center'
    ctx.fillStyle = '#53667a'
    ctx.font = '18px system-ui'
    ctx.fillText(
        'Adapted from © 2016 Fjodor van Veen  ·  Asimov Institute',
        512,
        623,
    )
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 5),
        new THREE.MeshBasicMaterial({ map, toneMapped: false }),
    )
    mesh.name = title + ' (' + id + ')'
    return mesh
}
