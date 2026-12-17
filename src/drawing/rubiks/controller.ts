import {
    apply,
    inverse,
    parse,
    pieces,
    randomMoves,
    replay,
    rotation,
    solution,
    solved,
    type Pieces,
} from './model'

export interface Step {
    move: string
    description?: string
}
export interface Timing {
    moveDuration?: number
    pauseBetweenMoves?: number
}
export interface View {
    sync(state: Pieces): void
    preview(move: string, angle: number): void
}
const asSteps = (moves: string[]) => moves.map((move) => ({ move }))
export class CubeController {
    private state = pieces()
    private prefix: string[] = []
    steps: Step[] = []
    index = 0
    private rate = 1
    get speed() {
        return this.rate
    }
    set speed(value: number) {
        if (!Number.isFinite(value) || value <= 0)
            throw Error('Speed must be positive.')
        this.rate = value
    }
    guided = false
    repeat = false
    playing = false
    change = () => {}
    private duration = 480
    private gap = 260
    private wait = 0
    private manual = false
    private pending: (() => void)[] = []
    private active?: {
        move: string
        from: number
        to: number
        duration: number
        elapsed: number
        direction: number
    }
    constructor(private view: View) {
        view.sync(this.state)
    }
    get busy() {
        return !!this.active || this.playing
    }
    get canTurn() {
        return !this.guided && !this.playing && (!this.active || this.manual)
    }
    get current() {
        return this.active?.move
    }
    getHistory() {
        return this.prefix.concat(
            this.steps.slice(0, this.index).map((s) => s.move),
        )
    }
    // Preserve both the position and the redo branch while studying a lesson.
    bookmark() {
        const prefix = this.prefix.slice(),
            steps = this.steps.slice(),
            index = this.index
        const timing = {
            moveDuration: this.duration,
            pauseBetweenMoves: this.gap,
        }
        return () => {
            this.setState({ version: 1, moves: prefix })
            this.load(steps, timing)
            this.seek(index)
        }
    }
    getState() {
        return { version: 1, moves: this.getHistory() }
    }
    isSolved() {
        return solved(this.state)
    }
    private finish() {
        this.playing = false
        this.manual = false
        this.wait = 0
        this.pending.splice(0).forEach((done) => done())
    }
    private stop() {
        this.finish()
        this.active = undefined
        this.view.sync(this.state)
    }
    private completion() {
        return new Promise<void>((done) => this.pending.push(done))
    }
    setState(snapshot: { version: number; moves: string[] }) {
        if (snapshot.version !== 1 || !Array.isArray(snapshot.moves))
            throw Error('Invalid cube state')
        const moves = parse(snapshot.moves)
        this.stop()
        this.prefix = moves
        this.steps = []
        this.index = 0
        this.state = replay(moves)
        this.view.sync(this.state)
        this.change()
    }
    reset() {
        this.setState({ version: 1, moves: [] })
    }
    scramble(count = 25) {
        const moves = randomMoves(count)
        this.load(asSteps(moves), { moveDuration: 200, pauseBetweenMoves: 0 })
        this.seek(moves.length)
        return moves
    }
    pathTo(target: ReturnType<CubeController['getState']>) {
        if (target.version !== 1 || !Array.isArray(target.moves))
            throw Error('Invalid cube state')
        const from = this.getHistory(),
            to = parse(target.moves)
        let common = 0
        while (common < from.length && from[common] === to[common]) common++
        return from
            .slice(common)
            .reverse()
            .map(inverse)
            .concat(to.slice(common))
    }
    solve() {
        return solution(this.getHistory())
    }
    load(steps: Step[], options: Timing = {}) {
        const validated = steps.map(({ move, description }) => {
            const tokens = parse(move)
            if (tokens.length !== 1) throw Error('Expected one turn per step.')
            return { move: tokens[0], description }
        })
        const { moveDuration = 480, pauseBetweenMoves = 260 } = options
        if (
            ![moveDuration, pauseBetweenMoves].every(
                (n) => Number.isFinite(n) && n >= 0,
            )
        )
            throw Error('Invalid playback timing.')
        this.stop()
        this.prefix = this.getHistory()
        this.steps = validated
        this.index = 0
        this.duration = moveDuration
        this.gap = pauseBetweenMoves
        this.change()
    }
    sequence(algorithm: string | string[], options?: Timing) {
        return this.demonstrate(asSteps(parse(algorithm)), options)
    }
    demonstrate(steps: Step[], options?: Timing) {
        this.load(steps, options)
        return this.play()
    }
    seek(index: number) {
        if (!Number.isInteger(index) || index < 0 || index > this.steps.length)
            throw Error('Invalid move index.')
        this.stop()
        this.index = index
        this.state = replay(this.getHistory())
        this.view.sync(this.state)
        this.change()
    }
    play() {
        if (!this.steps.length) return Promise.resolve()
        if (this.index === this.steps.length && !this.active) this.seek(0)
        this.playing = true
        this.change()
        return this.completion()
    }
    pause(ms?: number): Promise<void> {
        if (ms !== undefined) return new Promise((done) => setTimeout(done, ms))
        this.playing = false
        this.change()
        return Promise.resolve()
    }
    private turn(
        move: string,
        direction: number,
        from = 0,
        duration = this.duration,
    ) {
        const to =
            direction === 0
                ? 0
                : from && move.endsWith('2')
                  ? Math.sign(from) * Math.PI
                  : (rotation(move).count * Math.PI) / 2
        this.active = { move, direction, from, to, duration, elapsed: 0 }
        this.change()
    }
    move(input: string, from = 0) {
        const moves = parse(input)
        if (moves.length !== 1) throw Error('Expected one turn.')
        if (!this.canTurn)
            throw Error(
                'Pause playback and finish the current turn before moving.',
            )
        if (!this.active) {
            this.finish()
            if (this.index !== this.steps.length)
                this.steps = this.steps.slice(0, this.index)
        }
        this.manual = true
        this.steps.push({ move: moves[0] })
        this.duration = 220
        this.gap = 0
        if (!this.active) this.turn(moves[0], 1, from, from ? 135 : 220)
        else this.change()
        return this.completion()
    }
    cancelDrag(move: string, from: number) {
        this.turn(move, 0, from, 130)
    }
    undo() {
        if (this.active) return
        this.finish()
        if (!this.index && this.prefix.length) {
            this.steps.unshift({ move: this.prefix.pop()! })
            this.index++
        }
        if (this.index) this.turn(inverse(this.steps[this.index - 1].move), -1)
        else this.change()
    }
    redo() {
        if (this.active) return
        this.finish()
        if (this.index < this.steps.length)
            this.turn(this.steps[this.index].move, 1)
        else this.change()
    }
    tick(ms: number) {
        if (!this.active && this.playing) {
            this.wait -= ms * this.speed
            if (this.wait > 0) return
            if (this.index === this.steps.length) {
                if (!this.repeat) {
                    this.finish()
                    this.change()
                    return
                }
                this.index = 0
                this.state = replay(this.prefix)
                this.view.sync(this.state)
            }
            this.turn(this.steps[this.index].move, 1)
        }
        const turn = this.active
        if (!turn) return
        turn.elapsed += ms * this.speed
        const t = turn.duration ? Math.min(1, turn.elapsed / turn.duration) : 1
        this.view.preview(
            turn.move,
            turn.from + (turn.to - turn.from) * t * t * (3 - 2 * t),
        )
        if (t < 1) return
        if (turn.direction) {
            apply(this.state, turn.move)
            this.index += turn.direction
        }
        this.active = undefined
        this.view.sync(this.state)
        if (this.playing) {
            if (this.index === this.steps.length && !this.repeat) this.finish()
            else this.wait = this.gap
        } else if (this.manual && this.index < this.steps.length) {
            this.turn(this.steps[this.index].move, 1)
        } else if (this.manual || this.index === this.steps.length)
            this.finish()
        this.change()
    }
}
