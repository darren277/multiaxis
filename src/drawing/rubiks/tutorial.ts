import { apply, parse, replay, solved, type Pieces, type Vec } from './model'

type Piece = Pieces[number]
export type Method = 'beginner' | 'sheet'
export type Instruction = {
    move: string
    description: string
    algorithm: string
    part: number
    purpose: string
}
export type Stage = {
    title: string
    goal: string
    check: string
    steps: Instruction[]
}
export const example = parse(
    "F2 D R U2 B' L D2 R' U B2 L2 D F' R2 B U2 L' D' F U",
)
const U = ['U', "U'", 'U2'],
    Y = ['y', "y'", 'y2']
const sides = ['F', 'R', 'B', 'L']
const names = [
    ['orange', 'red'],
    ['yellow', 'white'],
    ['green', 'blue'],
]
const size = (p: Piece) => p.home.filter(Boolean).length
const color = (p: Piece) =>
    p.home
        .map((n, i) => (n ? names[i][n > 0 ? 1 : 0] : ''))
        .filter(Boolean)
        .join('–')
const eq = (a: Vec, b: Vec) => a.every((v, i) => v === b[i])
const clone = (s: Pieces) =>
    s.map((p) => ({
        ...p,
        pos: p.pos.slice() as Vec,
        basis: p.basis.map((v) => v.slice() as Vec),
    }))
function after(state: Pieces, word: string) {
    const copy = clone(state)
    for (const m of parse(word)) apply(copy, m)
    return copy
}
function destination(s: Pieces, p: Piece): Vec {
    const result: Vec = [0, 0, 0]
    for (const c of s)
        if (size(c) === 1 && c.home.some((v, i) => v && v === p.home[i])) {
            c.pos.forEach((n, i) => (result[i] += n))
        }
    return result
}
function placed(s: Pieces, p: Piece) {
    return eq(p.pos, destination(s, p))
}
function correct(s: Pieces, p: Piece) {
    return (
        placed(s, p) &&
        p.home.every(
            (v, i) =>
                !v ||
                s.some(
                    (c) =>
                        size(c) === 1 &&
                        c.home[i] === v &&
                        eq(c.basis[i], p.basis[i]),
                ),
        )
    )
}
const yellow = (p: Piece) => p.home[1] === -1
const white = (p: Piece) => p.home[1] === 1
const petal = (p: Piece) => white(p) && size(p) === 2 && p.basis[1][1] === 1
const onTop = (p: Piece) => p.basis[1][1] === -1
const cross = (s: Pieces) =>
    s.filter((p) => yellow(p) && size(p) === 2).every(onTop)
const count = (s: Pieces) => s.filter(petal).length

// Search only within the current teaching stage. A branch is a known
// algorithm or alignment turn, never an arbitrary whole-cube solution.
function route(
    start: Pieces,
    options: string[],
    goal: (s: Pieces) => boolean,
    key: (s: Pieces) => string,
) {
    const queue = [{ state: start, path: [] as string[] }]
    const seen = new Set([key(start)])
    for (let i = 0; i < queue.length; i++) {
        const { state, path } = queue[i]
        if (goal(state)) return path
        for (const alg of options) {
            const next = after(state, alg)
            if (goal(next)) return [...path, alg]
            const id = key(next)
            if (!seen.has(id)) {
                seen.add(id)
                queue.push({ state: next, path: [...path, alg] })
            }
        }
    }
    throw Error('No route through this stage.')
}
const signature = (s: Pieces) =>
    s.map((p) => p.pos.join('') + ':' + p.basis[1].join('')).join('|')
const lastKey = (s: Pieces) =>
    signature(s.filter((p) => yellow(p) || size(p) === 1))
const rotations = ['', ...Y]
const align = ['', ...U]
function find(options: string[], test: (m: string) => boolean) {
    const match = options.find(test)
    if (match === undefined) throw Error('Could not line up the target piece.')
    return match
}

const right = "U R U' R' U' F' U F",
    left = "U' L' U L U F U' F'"
const line = "F R U R' U' F'",
    elbow = "F U R U' R' F'"
const sune = "R U R' U R U2 R'",
    anti = "R U2 R' U' R U' R'"
const cycle = "U R U' L' U R' U' L",
    twist = "R' D' R D"
const corners = "R2 B2 R F R' B2 R F' R"
const edgeA = "M2 U' M' U2 M U' M2",
    edgeB = "M2 U M' U2 M U M2"
const opposite = "M2 U' M2 U2 M2 U' M2",
    adjacent = "M U' M2 U' M2 U' M U2 M2 U"

// The explanation at index i describes the physical job of turn i.
const reasons: Record<string, string[]> = {
    "R U R' U'": [
        'Lift the right slot into the working layer.',
        'Move the corner across the opening.',
        'Lower the right side to restore the white cross.',
        'Reset the top so we can check the corner or repeat.',
    ],
    [right]: [
        'Move the edge away from its right-hand slot.',
        'Lift the white corner out of that slot.',
        'Bring the edge back above the opening.',
        'Lower the right side to pair the edge with its corner.',
        'Move the pair clear of the front face.',
        'Open the front of the slot.',
        'Return the pair over the slot.',
        'Close the front to seat both pieces.',
    ],
    [left]: [
        'Move the edge away from its left-hand slot.',
        'Lift the white corner out on the left.',
        'Bring the edge back over the opening.',
        'Lower the left side to form the pair.',
        'Move the pair clear of the front face.',
        'Open the front of the slot.',
        'Return the pair over the slot.',
        'Close the front to restore the white layer.',
    ],
    [line]: [
        'Open the front so a side turn can flip edges.',
        'Lift the right column into the top.',
        'Shift the working edges across the top.',
        'Return the right column.',
        'Undo the top offset with the edges rearranged.',
        'Close the front and check the yellow cross.',
    ],
    [elbow]: [
        'Open the front to work on two adjacent edges.',
        'Shift the top pair into position.',
        'Lift the right column.',
        'Bring the top back across the open slot.',
        'Restore the right side.',
        'Close the front and check the yellow edges.',
    ],
    [sune]: [
        'Lift the right pair.',
        'Move its corner away from the slot.',
        'Return the right side.',
        'Present the next corner.',
        'Reopen the right slot.',
        'Carry the waiting pair back across the top.',
        'Close the slot and restore the first two layers.',
    ],
    [anti]: [
        'Open the right slot.',
        'Send the lifted pair to the opposite side.',
        'Restore the right column.',
        'Bring the next corner into reach.',
        'Reopen the right slot.',
        'Return the pair above its home.',
        'Close the slot and check yellow.',
    ],
    [cycle]: [
        'Move the front-right corner out of the way.',
        'Open the right side.',
        'Restore the top offset.',
        'Open the left side for the exchange.',
        'Carry the exchanged corner across.',
        'Close the right side.',
        'Restore the top alignment.',
        'Close the left side, leaving the front-right corner in place.',
    ],
    [twist]: [
        'Lower the target slot on the right.',
        'Shift the lower layer to change the corner’s orientation.',
        'Lift the right column back.',
        'Always finish this turn to restore the bottom offset.',
    ],
    [corners]: [
        'Send the right pair down.',
        'Transfer the back pair to the lower layer.',
        'Bring one corner up to the front.',
        'Open the front to exchange corners.',
        'Return the right column.',
        'Undo the back half-turn.',
        'Bring the exchanged corner up.',
        'Close the front.',
        'Close the right side to finish the three-corner cycle.',
    ],
}
const sliceReasons = [
    'Move the middle slice to separate the working edges.',
    'Line up the next top edge with the slice.',
    'Exchange the aligned edges through the middle.',
    'Bring the opposite top edge into reach.',
    'Restore the slice with a different edge in place.',
    'Set up the last exchange.',
    'Restore the centres and finish the edge cycle.',
]
for (const alg of [edgeA, edgeB, opposite]) reasons[alg] = sliceReasons
reasons[adjacent] = [
    'Open the middle slice.',
    'Bring a neighbouring edge across.',
    'Swap the exposed slice edges.',
    'Present the next adjacent edge.',
    'Exchange the second pair.',
    'Realign the working edges.',
    'Return the displaced slice.',
    'Bring the opposite pair into position.',
    'Restore the middle slice.',
    'Align the top corners with their centres.',
]

export function tutorial(start: string[], method: Method): Stage[] {
    const state = replay(start)
    const stages: Stage[] = []
    function stage(title: string, goal: string, check: string) {
        stages.push({ title, goal, check, steps: [] })
    }
    function emit(algorithm: string, purpose: string, notes?: string[]) {
        const moves = parse(algorithm)
        moves.forEach((move, part) => {
            stages[stages.length - 1].steps.push({
                move,
                purpose,
                algorithm,
                part,
                description:
                    notes?.[part] ?? reasons[algorithm]?.[part] ?? purpose,
            })
            apply(state, move)
        })
    }
    function alignSlot(p: Piece, slot: Vec, why: string) {
        const spin = find(rotations, (m) => eq(after(state, m)[p.id].pos, slot))
        emit(spin, why)
    }
    function last(
        options: string[],
        goal: (s: Pieces) => boolean,
        why: Record<string, string>,
    ) {
        const path = route(state, options, goal, lastKey)
        for (const [i, alg] of path.entries()) {
            const next = path[i + 1]
            let purpose = why[alg]
            if (!purpose) {
                if (alg[0] === 'y')
                    purpose =
                        next === cycle
                            ? 'Turn the whole cube so the top front-right corner stays out of the three-corner exchange.'
                            : 'Regrip the cube to match the edge exchange without disturbing the solved corners.'
                else if (next === line || next === elbow)
                    purpose =
                        next === line
                            ? 'Turn the yellow line across the top from left to right. This puts both unflipped edges in reach.'
                            : 'Put the two yellow arms at the back and left, ready to flip the other pair.'
                else if (next === sune || next === anti)
                    purpose =
                        method === 'beginner'
                            ? 'Set up the edge cycle. It leaves the front edge in place and moves the other three.'
                            : 'Rotate the top to put the three corners we want to twist in the path of the next pattern.'
                else if (next === corners)
                    purpose =
                        'Set up the corner cycle. The front-left corner will stay put as the other three trade places.'
                else
                    purpose =
                        'Turn the top as a unit so the side colours line up with their centres.'
            }
            emit(alg, purpose)
        }
    }
    stage(
        'White cross',
        'Make a daisy of four white edges around yellow. Match each side colour to its centre before folding that petal down.',
        'White cross underneath, with all four side colours matching their centres.',
    )
    const centres = state.filter((p) => size(p) === 1)
    const orient = route(
        centres,
        ['z2', 'x', "x'", 'z', "z'", 'x2', ...Y],
        (s) => s.every((p) => eq(p.pos, [-p.home[0], -p.home[1], p.home[2]])),
        (s) => s.map((p) => p.pos.join()).join('|'),
    )
    for (const m of orient)
        emit(
            m,
            'Regrip the entire cube to put yellow above white and blue at the front. Centres define where each piece belongs.',
        )
    const whites = state.filter((p) => white(p) && size(p) === 2)
    if (!whites.every((p) => correct(state, p))) {
        while (count(whites) < 4) {
            const n = count(whites)
            const path = route(
                whites,
                [
                    ...sides.flatMap((f) => [f, f + "'", f + '2']),
                    ...U,
                    'D',
                    "D'",
                    'D2',
                ],
                (s) => count(s) > n,
                signature,
            )
            let end = whites
            for (const m of path) end = after(end, m)
            const target = whites.find((p, i) => !petal(p) && petal(end[i]))!
            for (const [i, m] of path.entries()) {
                const purpose = 'Daisy · ' + color(target) + ' edge'
                const text =
                    i === path.length - 1
                        ? 'Bring white up next to yellow. We now have ' +
                          (n + 1) +
                          ' of 4 petals.'
                        : m[0] === 'U'
                          ? 'Move a petal aside so the next edge has a free landing spot.'
                          : 'Line up the ' +
                            color(target) +
                            ' edge for the lift without losing the other petals.'
                emit(m, purpose, [text])
            }
        }
        for (const p of whites) {
            const dest = destination(state, p)
            const face =
                dest[0] === 1
                    ? 'R'
                    : dest[0] === -1
                      ? 'L'
                      : dest[2] === 1
                        ? 'F'
                        : 'B'
            const top = find(align, (m) =>
                eq(after(state, m)[p.id].pos, [dest[0], 1, dest[2]]),
            )
            emit(
                top,
                'Match the ' +
                    color(p) +
                    ' petal to the centre of ' +
                    face +
                    '.',
            )
            emit(
                face + '2',
                'Fold the matched ' +
                    color(p) +
                    ' edge down. A half-turn puts white underneath without reversing its side colour.',
            )
        }
    }
    stage(
        'White corners',
        'Find each corner by its three colours. Hold its destination at bottom front-right and repeat the four-turn trigger until white faces down.',
        'The bottom is white and the first row of every side is a solid colour.',
    )
    for (const p of state.filter((p) => white(p) && size(p) === 3)) {
        if (correct(state, p)) continue
        if (p.pos[1] === -1) {
            alignSlot(
                p,
                [1, -1, 1],
                'Bring the misplaced ' +
                    color(p) +
                    ' corner to the front-right slot.',
            )
            emit(
                "R U R' U'",
                'Lift the misplaced ' +
                    color(p) +
                    ' corner into the working layer.',
            )
        }
        const y = find(rotations, (m) => {
            const s = after(state, m)
            return eq(destination(s, s[p.id]), [1, -1, 1])
        })
        emit(
            y,
            'Put the home of the ' +
                color(p) +
                ' corner at bottom front-right.',
        )
        emit(
            find(align, (m) => eq(after(state, m)[p.id].pos, [1, 1, 1])),
            'Place the ' +
                color(p) +
                ' corner directly above the slot with the same three colours.',
        )
        for (let i = 0; !correct(state, p); i++) {
            if (i >= 5) throw Error('Corner did not seat.')
            emit(
                "R U R' U'",
                (i ? 'Repeat for ' : 'Insert ') +
                    color(p) +
                    '. Finish all four moves before checking white.',
            )
        }
    }
    stage(
        'Middle edges',
        'Find an edge without yellow. Match its front sticker to a centre. Its other colour tells you whether to insert left or right.',
        'Two complete rows on each side. Keep yellow up for the last layer.',
    )
    for (const p of state.filter((p) => size(p) === 2 && p.home[1] === 0)) {
        if (correct(state, p)) continue
        if (!p.pos[1]) {
            alignSlot(
                p,
                [1, 0, 1],
                'Bring the trapped ' + color(p) + ' edge to front-right.',
            )
            emit(
                right,
                'Replace the trapped ' +
                    color(p) +
                    ' edge with a temporary edge to free it.',
            )
        }
        const side = p.basis.findIndex((v, i) => p.home[i] !== 0 && v[1] === 0)
        const center = centres.find((c) => c.home[side] === p.home[side])!
        alignSlot(
            center,
            [0, 0, 1],
            'Face the centre matching the side sticker of ' + color(p) + '.',
        )
        emit(
            find(align, (m) => eq(after(state, m)[p.id].pos, [0, 1, 1])),
            'Move ' + color(p) + ' to top-front to match its side centre.',
        )
        const goRight = destination(state, p)[0] === 1
        emit(
            goRight ? right : left,
            'Insert ' +
                color(p) +
                ' to the ' +
                (goRight ? 'right' : 'left') +
                ', where its other colour belongs.',
        )
    }
    stage(
        'Yellow cross',
        'Look only at the four top edges. Hold a line horizontally or an L at back-left. A dot needs more than one pass.',
        'All four yellow edge stickers face up. Their side colours may still be out of order.',
    )
    last([...U, line, elbow], cross, {
        [line]: 'Flip two yellow edges with the line algorithm. From a dot, this creates an L.',
        [elbow]:
            'Use the L algorithm to flip the remaining pair of yellow edges.',
    })
    const edges = (s: Pieces) =>
        s.filter((p) => size(p) === 2 && yellow(p)).every((p) => correct(s, p))
    const cornersPlaced = (s: Pieces) =>
        s.filter((p) => size(p) === 3 && yellow(p)).every((p) => placed(s, p))
    if (method === 'beginner') {
        stage(
            'Match yellow edges',
            'Look at the side of each yellow edge. Cycle three edges while holding one fixed, then turn the top to align the cross. Ignore corners for now.',
            'Each yellow edge matches the side centre below it.',
        )
        last([...U, sune], edges, {
            [sune]: 'Keep the front edge fixed while cycling the other three. The corners can change.',
        })
        stage(
            'Position the corners',
            'A corner is in its slot if its colours match the three neighbouring centres, even when twisted. Hold a correct corner at front-right. If none match, cycle once.',
            'All four corners are in their own slots. Yellow may face sideways.',
        )
        last([...Y, cycle], cornersPlaced, {
            [cycle]:
                'Keep the top front-right corner in place and cycle the other three.',
        })
        stage(
            'Twist the corners',
            'Keep the cube facing the same way. Repeat the four turns at top front-right until yellow faces up. Use only U to bring in the next corner. Temporary disruption below is normal.',
            'Yellow faces up, the lower layers are restored and all six faces are solid.',
        )
        if (!solved(state)) {
            for (let slot = 0; slot < 4; slot++) {
                const p = state.find((q) => eq(q.pos, [1, 1, 1]))!
                for (let n = 0; !onTop(p); n++) {
                    if (n >= 4) throw Error('Corner did not orient.')
                    emit(
                        twist,
                        'Twist the ' +
                            color(p) +
                            ' corner. Keep going until yellow is up and all four turns are complete.',
                    )
                }
                emit(
                    'U',
                    slot === 3
                        ? 'Restore the original top alignment to finish the cube.'
                        : 'Advance one corner without turning the whole cube. Keep the disturbed lower layers in the same position.',
                )
            }
        }
    } else {
        stage(
            'Yellow corners',
            'Follow the sheet’s yellow-face approach. Use the two mirror patterns to turn the yellow corners upward, even if their side colours are mixed.',
            'All nine top stickers are yellow. The sides may still have mismatched pieces.',
        )
        last(
            [...U, sune, anti],
            (s) => s.filter((p) => yellow(p)).every(onTop),
            {
                [sune]: 'Use the sheet’s second pattern (Sune) to twist three corners.',
                [anti]: 'Use the sheet’s first pattern (anti-Sune) to twist three corners the other way.',
            },
        )
        stage(
            'Top layer corners',
            'Look for pairs of matching corner stickers on the sides. Cycle corners without disturbing yellow. Align the top to put every pair over its matching centre.',
            'All top corners match the side centres, even if the edges between them do not.',
        )
        last([...U, corners], cornersPlaced, {
            [corners]:
                'Hold the front-left corner fixed and cycle the other three without turning yellow away from the top.',
        })
        stage(
            'Top layer edges',
            'Keep the yellow face up. M turns the middle slice like L. Match the pattern of misplaced edges to a three-cycle, opposite swap or adjacent swap.',
            'All four edges match. The cube is solved.',
        )
        last([...Y, edgeA, edgeB, opposite, adjacent], edges, {
            [edgeA]:
                'Keep front fixed. Cycle left to back, back to right and right to left.',
            [edgeB]:
                'Keep front fixed. Cycle left to right, right to back and back to left.',
            [opposite]: 'Swap both opposite pairs. Use only one final M2.',
            [adjacent]:
                'Swap front with right and left with back, then realign the top.',
        })
    }
    if (!solved(state))
        throw Error('Tutorial did not finish in a solved state.')
    return stages
}
