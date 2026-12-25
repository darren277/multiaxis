import type { CubeView } from './view'
import type { CubeController } from './controller'
import { example, tutorial, type Method, type Stage } from './tutorial'
import { parse } from './model'

const faces: Record<string, string> = {
    R: 'Right',
    L: 'Left',
    U: 'Top',
    D: 'Bottom',
    F: 'Front',
    B: 'Back',
    M: 'Middle like L',
    x: 'Whole cube like R',
    y: 'Whole cube like U',
    z: 'Whole cube like F',
}
const pretty = (s: string) => s.replace(/'/g, '′')
function instruction(move: string) {
    return (
        faces[move[0]] +
        ' ' +
        (move.endsWith('2') ? '180°' : move.endsWith("'") ? '↶ 90°' : '↷ 90°')
    )
}

export function mountGuide(
    ui: HTMLElement,
    cube: CubeController,
    view: CubeView,
    home: () => void,
) {
    const dock = ui.querySelector<HTMLElement>('.cube-dock')!
    const box = document.createElement('section')
    box.hidden = true
    box.className = 'cube-guide'
    box.innerHTML = `
        <div class="guide-bar">
            <select aria-label="Tutorial method"><option value="beginner">Beginner</option><option value="sheet">Cheat sheet</option></select>
            <select aria-label="Tutorial stage"></select>
            <button data-guide="exit">Exit</button>
        </div>
        <div class="guide-goal"></div>
        <div class="guide-why"></div>
        <div class="guide-step" aria-live="polite">
            <b></b><span></span>
        </div>
        <div class="guide-formula"></div>
        <details><summary>How to follow this method</summary>
        <p></p>
        <div>Centres define the colours of the faces. Edges have two stickers and corners have three. Read clockwise facing the named side. A prime (′) means reverse and 2 means a half-turn. Lowercase x, y and z turn the whole cube like R, U and F. M moves the middle column like L.</div>
        <div>The brighter layer turns next. Drag to inspect any side. Home restores the reference view. Use [ and ] to step. Play runs one stage. Exit returns to your starting position.</div>
        </details>`
    dock.prepend(box)
    const [methods, chapters] = Array.from(box.querySelectorAll('select'))
    const find = (s: string) => box.querySelector<HTMLElement>(s)!
    const button = (name: string) =>
        ui.querySelector<HTMLButtonElement>('[data-action="' + name + '"]')!
    const player = ui.querySelector<HTMLElement>('.cube-player')!
    const tools = ui.querySelector<HTMLElement>('.cube-tools')!
    const details = find('details') as HTMLDetailsElement
    let stages: Stage[] = []
    let chapter = 0
    let start: string[] = []
    let restore: () => void
    let wasCollapsed = false,
        wasRepeating = false,
        usingExample = false,
        loading = false
    let method: Method = 'beginner'
    function showStage(index: number) {
        chapter = index
        chapters.value = String(index)
        const stage = stages[index]
        const before = start.slice()
        for (const earlier of stages.slice(0, index))
            before.push(...earlier.steps.map((s) => s.move))
        loading = true
        cube.setState({ version: 1, moves: before })
        cube.load(stage.steps, { moveDuration: 760, pauseBetweenMoves: 1900 })
        loading = false
        details.open = false
        cube.change()
    }
    function switchMethod(next: Method, index: number) {
        stages = tutorial(start, next)
        methods.value = method = next
        chapters.replaceChildren(
            ...stages.map(
                (s, i) => new Option(i + 1 + '/7 · ' + s.title, String(i)),
            ),
        )
        find('p').textContent =
            (usingExample
                ? 'This is a practice scramble. '
                : 'This is your current scramble. ') +
            (method === 'beginner'
                ? 'Build two layers, match yellow edges, position corners and twist them last.'
                : 'The sheet makes the whole yellow face first, then places corners and edges. We build white underneath to keep yellow up throughout. Ri means R′, and Ui2 is U2. The verified left insert uses L′ then L. Use one final M2 for opposite swaps and a final U to align adjacent swaps.')
        showStage(index)
    }
    function open(next: Method, index = 0) {
        restore = cube.bookmark()
        usingExample = cube.isSolved()
        start = usingExample ? example.slice() : cube.getHistory()
        wasCollapsed = player.hidden
        wasRepeating = cube.repeat
        cube.repeat = false
        cube.guided = true
        tools.hidden = true
        player.hidden = false
        box.hidden = false
        dock.classList.add('guided')
        home()
        switchMethod(next, index)
    }
    function close() {
        view.highlightLayer()
        cube.guided = false
        box.hidden = true
        tools.hidden = false
        player.hidden = wasCollapsed
        dock.classList.remove('guided')
        cube.repeat = wasRepeating
        button('next').textContent = '▶'
        button('next').setAttribute('aria-label', 'Next move or redo')
        restore()
    }
    function update() {
        if (!cube.guided || loading) return
        const stage = stages[chapter]
        const done = cube.index === stage.steps.length && !cube.current
        const final = chapter === stages.length - 1
        const active = stage.steps[cube.index]
        view.highlightLayer(cube.current || active?.move)
        find('.guide-goal').textContent = stage.goal
        find('.guide-why').textContent = done
            ? final
                ? 'Solved!'
                : stage.steps.length
                  ? 'Stage complete'
                  : 'Already complete'
            : active?.purpose === active?.description
              ? active.move.match(/^[xyz]/)
                  ? 'Reorient the whole cube'
                  : 'Move ' + (cube.index + 1) + ' of ' + stage.steps.length
              : active?.purpose || ''
        const move = cube.current || active?.move
        find('.guide-step b').textContent = done
            ? 'Check'
            : move
              ? pretty(move) + ' · ' + instruction(move)
              : ''
        find('.guide-step span').textContent = done
            ? stage.check
            : cube.current && cube.current !== active?.move
              ? 'Reverse the last turn to inspect the previous position.'
              : active?.description || ''
        const formula = find('.guide-formula')
        formula.replaceChildren()
        if (!done && active) {
            parse(active.algorithm).forEach((token, i) => {
                const item = document.createElement('span')
                item.textContent = pretty(token)
                if (i === active.part) item.className = 'now'
                formula.append(item)
            })
        }
        button('prev').disabled = !!cube.current || (!cube.index && !chapter)
        const next = button('next')
        next.textContent = done ? (final ? 'Finish' : 'Next stage') : 'Step ▶'
        next.setAttribute('aria-label', next.textContent)
        next.disabled = !!cube.current
        button('play').textContent = cube.playing
            ? 'Pause'
            : done
              ? 'Replay'
              : 'Play'
    }
    function next() {
        if (cube.current) return
        if (cube.index < cube.steps.length) cube.redo()
        else if (chapter < stages.length - 1) showStage(chapter + 1)
        else close()
    }
    function previous() {
        if (cube.current) return
        if (cube.index) cube.undo()
        else if (chapter) {
            showStage(chapter - 1)
            cube.seek(cube.steps.length)
        }
    }
    function share(url: URL) {
        url.searchParams.set('tutorial', method)
        url.searchParams.set('stage', String(chapter + 1))
        url.searchParams.set('setup', start.join('_'))
        url.searchParams.set('speed', String(cube.speed))
    }
    button('tutorial').onclick = () => open('beginner')
    find('[data-guide="exit"]').onclick = close
    methods.onchange = () => {
        switchMethod(methods.value as Method, chapter)
        methods.blur()
    }
    chapters.onchange = () => {
        showStage(Number(chapters.value))
        chapters.blur()
    }
    return { open, update, previous, next, share }
}
