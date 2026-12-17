import { it, expect } from 'vitest'
import { example, tutorial } from '../src/drawing/rubiks/tutorial'
import {
    apply,
    parse,
    replay,
    solved,
    type Vec,
} from '../src/drawing/rubiks/model'

const inputs = [
    example,
    parse("L2 M E' S x y' R D F B2 R2 F2 R U"),
    parse('U'),
    parse("R U R' U'"),
    parse('M2 U M2 U2 M2 U M2'),
    parse("F L U' B2 R D' S E F2 M' x2 L z y' D2 F U"),
]
for (const method of ['beginner', 'sheet'] as const) {
    it.each(inputs.map((start, i) => ({ start, i })))(
        method + ' guide $i completes each stage',
        ({ start }) => {
            const state = replay(start)
            const stages = tutorial(start, method)
            expect(stages).toHaveLength(7)
            if (start === example)
                expect(stages.every((s) => s.steps.length > 0)).toBe(true)
            for (const [index, stage] of stages.entries()) {
                for (const step of stage.steps) {
                    expect(step.description.length).toBeGreaterThan(10)
                    expect(parse(step.algorithm)[step.part]).toBe(step.move)
                    apply(state, step.move)
                }
                // Check each visible sticker against the centre of the same colour.
                const centers = state.filter(
                    (p) => p.home.filter(Boolean).length === 1,
                )
                for (const piece of state) {
                    const corner = piece.home.filter(Boolean).length === 3
                    const white = piece.home[1] === 1
                    const yellow = piece.home[1] === -1
                    const target: Vec = [0, 0, 0]
                    piece.home.forEach((value, i) => {
                        if (!value) return
                        const centre = centers.find((c) => c.home[i] === value)!
                        centre.pos.forEach((n, j) => (target[j] += n))
                        const mustMatch =
                            (white && (!corner || index >= 1)) ||
                            (!yellow && index >= 2) ||
                            (yellow &&
                                i === 1 &&
                                index >= 3 &&
                                (!corner ||
                                    (method === 'sheet' && index >= 4))) ||
                            (yellow &&
                                method === 'beginner' &&
                                !corner &&
                                index >= 4)
                        if (mustMatch)
                            expect(piece.basis[i]).toEqual(centre.basis[i])
                    })
                    if (index >= 5 && corner) expect(piece.pos).toEqual(target)
                }
            }
            expect(solved(state)).toBe(true)
        },
    )
}
