export type Vec = [number, number, number]
export type Axis = 0 | 1 | 2
// Axis, layer (null for a whole-cube rotation), right-hand quarter turns.
export const turns: Record<string, [Axis, number | null, number]> = {
    R: [0, 1, -1],
    L: [0, -1, 1],
    M: [0, 0, 1],
    x: [0, null, -1],
    U: [1, 1, -1],
    D: [1, -1, 1],
    E: [1, 0, 1],
    y: [1, null, -1],
    F: [2, 1, -1],
    B: [2, -1, 1],
    S: [2, 0, -1],
    z: [2, null, -1],
}
export function parse(input: string | string[]): string[] {
    const text = (Array.isArray(input) ? input.join(' ') : input)
        .replace(/[′’]/g, "'")
        .replace(/[\s_,]/g, '')
    const result: string[] = []
    for (let i = 0; i < text.length; i++) {
        const letter = text[i]
        const key = /[xyz]/i.test(letter)
            ? letter.toLowerCase()
            : letter.toUpperCase()
        if (!turns[key])
            throw Error('Unknown move near “' + text.slice(i, i + 8) + '”')
        result.push(
            key + (text[i + 1] === "'" || text[i + 1] === '2' ? text[++i] : ''),
        )
    }
    return result
}
export function inverse(move: string) {
    return move.endsWith('2') ? move : move.length === 1 ? move + "'" : move[0]
}
export function rotation(move: string) {
    const [axis, layer, sign] = turns[move[0]]
    return {
        axis,
        layer,
        count: sign * (move[1] === '2' ? 2 : move[1] === "'" ? -1 : 1),
    }
}
export function randomMoves(count = 25) {
    if (!Number.isInteger(count) || count < 1 || count > 500)
        throw Error('Choose 1–500 scramble moves.')
    const moves: string[] = []
    while (moves.length < count) {
        const face = 'URFDLB'[Math.floor(Math.random() * 6)]
        if (
            moves.length &&
            rotation(moves[moves.length - 1]).axis === turns[face][0]
        )
            continue
        moves.push(face + ['', "'", '2'][Math.floor(Math.random() * 3)])
    }
    return moves
}

export function pieces() {
    return Array.from({ length: 27 }, (_, id) => {
        const home: Vec = [
            Math.floor(id / 9) - 1,
            (Math.floor(id / 3) % 3) - 1,
            (id % 3) - 1,
        ]
        const basis: Vec[] = [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
        ]
        return { id, home, pos: home.slice() as Vec, basis }
    })
}
export type Pieces = ReturnType<typeof pieces>

// Keep logical coordinates integral. Mesh transforms are only a projection.
export function apply(state: Pieces, move: string) {
    const { axis, layer, count } = rotation(move)
    const a = (axis + 1) % 3,
        b = (axis + 2) % 3
    for (const piece of state) {
        if (layer !== null && piece.pos[axis] !== layer) continue
        for (const v of [piece.pos, ...piece.basis]) {
            for (let n = 0; n < Math.abs(count); n++) {
                const t = v[a]
                v[a] = -Math.sign(count) * v[b] || 0
                v[b] = Math.sign(count) * t || 0
            }
        }
    }
}
export function solved(state: Pieces) {
    // A solved cube can be held in any orientation. Only visible stickers count.
    const directions = new Map<number, string>()
    for (const { home, basis } of state) {
        for (let i = 0; i < 3; i++) {
            if (!home[i]) continue
            const key = home[i] * (i + 1),
                normal = basis[i].join()
            if (directions.has(key) && directions.get(key) !== normal)
                return false
            directions.set(key, normal)
        }
    }
    return true
}
export function replay(moves: string[]) {
    const state = pieces()
    for (const m of moves) apply(state, m)
    return state
}
export async function solution(moves: string[]) {
    if (solved(replay(moves))) return []
    const reverse = moves.slice().reverse().map(inverse)
    if (moves.length < 5) return reverse
    const solver = await import('cube-solver')
    const notation = moves.join(' ')
    const answer = parse(solver.solve(notation, 'kociemba'))
    // Verify the library's conventions for slices and whole-cube turns.
    if (!solved(replay(moves.concat(answer)))) return reverse
    return answer.length < reverse.length ? answer : reverse
}
