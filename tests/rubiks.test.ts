import { describe, it, expect, vi } from 'vitest'
import { CubeController } from '../src/drawing/rubiks/controller'
import {
    apply,
    parse,
    inverse,
    pieces,
    replay,
    solved,
    solution,
    turns,
} from '../src/drawing/rubiks/model'

describe('cube notation', () => {
    it.each(Object.keys(turns))(
        '%s is reversible and has order four',
        (key) => {
            const state = pieces()
            apply(state, key)
            expect(state).not.toEqual(pieces())
            apply(state, inverse(key))
            expect(state).toEqual(pieces())
            expect(replay([key, key, key, key])).toEqual(pieces())
            expect(replay([key + '2'])).toEqual(replay([key, key]))
        },
    )
    it('uses clockwise turns viewed from each face', () => {
        const corner = (move: string) => replay([move])[26].pos
        expect(corner('R')).toEqual([1, 1, -1])
        expect(corner('F')).toEqual([1, -1, 1])
        expect(corner('U')).toEqual([-1, 1, 1])
        expect(replay(parse("R M' L'"))).toEqual(replay(['x']))
        expect(replay(parse("U E' D'"))).toEqual(replay(['y']))
        expect(replay(parse("F S B'"))).toEqual(replay(['z']))
    })
    it('parses pasted primes, compact turns and share links', () => {
        expect(parse('rU_R′u’ X2 S')).toEqual(['R', 'U', "R'", "U'", 'x2', 'S'])
        expect(() => parse('R Q U')).toThrow('Unknown move')
    })
    it('recognizes rotations and the six-cycle four-turn pattern', () => {
        expect(solved(replay(parse('xyz')))).toBe(true)
        expect(solved(replay(parse("R U R' U'")))).toBe(false)
        expect(replay(parse("R U R' U' ".repeat(6)))).toEqual(pieces())
    })
    it('returns a verified solution for a scramble', async () => {
        const moves = parse(
            "F2 U B2 D' R2 F2 U R D F L B2 U2 R' D2 F L B R U2 F2 B L D R2 U F D2 L B",
        )
        const answer = await solution(moves)
        expect(answer.length).toBeLessThan(moves.length)
        expect(solved(replay([...moves, ...answer]))).toBe(true)
    }, 15000)
})

const controller = () => new CubeController({ preview: vi.fn(), sync: vi.fn() })
describe('cube playback', () => {
    it('serializes rapid manual turns, undoes and drops redo after branching', async () => {
        const c = controller()
        const a = c.move('U'),
            b = c.move('F')
        c.tick(300)
        expect(c.getHistory()).toEqual(['U'])
        c.tick(300)
        await Promise.all([a, b])
        c.undo()
        c.tick(500)
        expect(c.getHistory()).toEqual(['U'])
        c.redo()
        c.tick(500)
        expect(c.getHistory()).toEqual(['U', 'F'])
        c.undo()
        c.tick(500)
        void c.move("D'")
        c.tick(500)
        expect(c.getHistory()).toEqual(['U', "D'"])
    })
    it('pauses at a move boundary, resumes and seeks from setup', async () => {
        const c = controller()
        c.setState({ version: 1, moves: ['R'] })
        const finished = c.sequence("R' M E", {
            moveDuration: 100,
            pauseBetweenMoves: 200,
        })
        c.tick(50)
        await c.pause()
        c.tick(50)
        c.tick(500)
        expect(c.index).toBe(1)
        expect(c.isSolved()).toBe(true)
        void c.play()
        c.tick(100)
        c.tick(100)
        c.tick(100)
        await finished
        c.seek(0)
        expect(c.getHistory()).toEqual(['R'])
        c.seek(2)
        expect(c.getHistory()).toEqual(['R', "R'", 'M'])
    })
    it('restores snapshots and computes a legal transition between two histories', () => {
        const c = controller()
        c.setState({ version: 1, moves: ['U', 'M', 'x', 'D2'] })
        const target = { version: 1, moves: ['U', 'E', "S'"] }
        const path = c.pathTo(target)
        expect(replay([...c.getHistory(), ...path])).toEqual(
            replay(target.moves),
        )
        const snapshot = c.getState()
        c.reset()
        expect(c.isSolved()).toBe(true)
        c.setState(snapshot)
        expect(c.getState()).toEqual(snapshot)
    })
    it('resets in flight without a stale completion changing the new state', async () => {
        const c = controller()
        const done = c.sequence('U R B')
        c.tick(10)
        c.reset()
        await done
        c.tick(500)
        expect(c.getHistory()).toEqual([])
        expect(c.busy).toBe(false)
    })
})
