import { mountGuide } from './guide'
import { Spherical, Vector3, type PerspectiveCamera } from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { parse, randomMoves, turns } from './model'
import { CubeController, type Step } from './controller'
import type { CubeView } from './view'
import { styles } from './styles'

const lesson: Step[] = [
    {
        move: 'R',
        description:
            'Lift the front-right column by turning the right face clockwise.',
    },
    {
        move: 'U',
        description: 'Turn the top clockwise. The front row travels left.',
    },
    {
        move: "R'",
        description:
            'Bring the right face back. Notice which pieces changed places.',
    },
    {
        move: "U'",
        description:
            'Reverse the top turn. Six consecutive cycles restore the cube. Loop replays from the start.',
    },
]
const names: Record<string, string> = {
    U: 'Top',
    D: 'Bottom',
    R: 'Right',
    L: 'Left',
    B: 'Back',
    F: 'Front',
    M: 'Middle, like L',
    S: 'Standing, like F',
    E: 'Equator, like D',
    x: 'Whole cube, like R',
    y: 'Whole cube, like U',
    z: 'Whole cube, like F',
}
function describe(move: string) {
    return (
        names[move[0]] +
        ' · ' +
        (move.endsWith('2')
            ? '180°'
            : move.endsWith("'")
              ? '90° counterclockwise'
              : '90° clockwise')
    )
}
export function panel(
    cube: CubeController,
    view: CubeView,
    renderer: import('three').WebGLRenderer,
    camera: PerspectiveCamera,
    controls: OrbitControls,
) {
    const canvas = renderer.domElement
    const host = canvas.parentElement!
    const ui = document.createElement('div')
    ui.className = 'cube-ui'
    ui.innerHTML = `<style>${styles}</style>
    <div class="cube-top">
        <span class="cube-status">Solved</span>
        <button data-action="share" title="Copy a link to replay these moves">Share</button>
        <button data-action="labels" aria-pressed="false">Labels</button>
        <button data-action="home" title="Restore camera (Home)">Home</button>
        <button data-action="help" aria-expanded="false">Controls</button>
    </div>
    <section class="cube-help" hidden>
        <strong>Turn a layer</strong> Drag a coloured square along a row or column. Drag farther for a half-turn.
        <strong>Inspect</strong> Drag the background or right-drag anywhere. Scroll to zoom. Arrow keys orbit. Home restores the view.
        <strong>Share</strong> Copy a link to the starting position and the full move list at the selected speed.
        <strong>Moves</strong> U D L R F B turn faces. M E S turn slices. X Y Z rotate the whole cube. Shift reverses a turn. Clockwise is viewed facing that side. Labels stay fixed as you orbit.
        <strong>Playback</strong> Space plays or pauses. [ and ] step. Ctrl/⌘ Z undoes, Ctrl/⌘ Y redoes. Enter R, R' or R2 for a clockwise, inverse or half-turn.
    </section>
    <div class="cube-dock">
        <div class="cube-tools">
            <button data-action="scramble">Scramble</button>
            <button data-action="solve">Solve</button>
            <button data-action="reset">Reset</button>
            <button class="accent" data-action="tutorial">Tutorial</button>
            <button data-action="lesson">Learn R U R′ U′</button>
            <button data-action="collapse" aria-label="Toggle playback panel" aria-expanded="true">−</button>
        </div>
        <div class="cube-player">
            <form><input aria-label="Algorithm" placeholder="Algorithm   e.g. R U R' U'" autocomplete="off" spellcheck="false"><button class="accent">Run</button></form>
            <div class="cube-line"><span class="cube-count"></span><div class="cube-track"></div><span class="cube-cue"></span></div>
            <div class="cube-info" role="status"></div>
            <div class="cube-transport">
                <button data-action="first" aria-label="Restart sequence">|◀</button>
                <button data-action="prev" aria-label="Previous move or undo">◀</button>
                <button data-action="play" class="accent">Play</button>
                <button data-action="next" aria-label="Next move or redo">▶</button>
                <button data-action="repeat" aria-pressed="false">Loop</button>
                <select aria-label="Playback speed">${[0.25, 0.5, 0.75, 1, 1.5, 2, 4].map((n) => '<option value="' + n + '">' + n + '×</option>').join('')}</select>
            </div>
        </div>
    </div>`
    host.appendChild(ui)
    // Restore shortcuts after clicking a tool, preserving keyboard tab navigation.
    ui.addEventListener('click', (event) => {
        if (event.detail && event.target instanceof HTMLButtonElement)
            event.target.blur()
    })
    const get = <T extends HTMLElement = HTMLElement>(s: string) =>
        ui.querySelector<T>(s)!
    const btn = (id: string) =>
        get<HTMLButtonElement>('[data-action="' + id + '"]')
    const info = get('.cube-info'),
        track = get('.cube-track'),
        dock = get('.cube-dock')
    const input = get<HTMLInputElement>('input'),
        speed = get<HTMLSelectElement>('select')
    const display = (error: unknown) => {
        info.textContent =
            error instanceof Error ? error.message : String(error)
    }
    const params = new URLSearchParams(location.search)
    const rate = Number(params.get('speed'))
    if (rate >= 0.1 && rate <= 8) cube.speed = rate
    if (!Array.from(speed.options).some((o) => Number(o.value) === cube.speed))
        speed.add(new Option(cube.speed + '×', String(cube.speed)))
    speed.value = String(cube.speed)
    speed.onchange = () => {
        cube.speed = Number(speed.value)
        speed.blur()
    }
    function layout() {
        const w = host.clientWidth,
            h = host.clientHeight
        if (!w || !h) return
        if (canvas.clientWidth !== w || canvas.clientHeight !== h)
            renderer.setSize(w, h)
        const top = get('.cube-top').offsetHeight + 20
        const bottom = dock.offsetHeight + 20
        const size = Math.min(w, Math.max(100, h - top - bottom))
        camera.zoom = (size / h) * 2.22
        camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h)
        camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(layout)
    observer.observe(dock)
    observer.observe(host)
    window.addEventListener('resize', layout)
    layout()
    if (host.clientHeight < 450) showPanel(false)
    const guide = mountGuide(ui, cube, view, () => btn('home').click())
    btn('share').onclick = async () => {
        const url = new URL(location.href)
        const history = cube.getHistory()
        const before = history.slice(0, history.length - cube.index)
        const moves = cube.steps.map((s) => s.move)
        for (const key of [
            'tutorial',
            'stage',
            'setup',
            'algorithm',
            'scramble',
            'autoplay',
            'speed',
        ])
            url.searchParams.delete(key)
        if (cube.guided) guide.share(url)
        else if (before.length) url.searchParams.set('setup', before.join('_'))
        if (!cube.guided && moves.length) {
            url.searchParams.set('algorithm', moves.join('_'))
            url.searchParams.set('speed', String(cube.speed))
        }
        try {
            await navigator.clipboard.writeText(url.href)
            btn('share').textContent = 'Copied'
            setTimeout(() => (btn('share').textContent = 'Share'), 1800)
        } catch {
            window.prompt('Copy the replay link', url.href)
        }
    }
    let lastSteps: Step[] = []
    let lastLength = -1
    cube.change = () => {
        const { steps, index, current } = cube
        const n = steps.length
        get('.cube-status').textContent = cube.isSolved() ? 'Solved' : 'Mixed'
        btn('play').textContent = cube.playing
            ? 'Pause'
            : n && index === n
              ? 'Replay'
              : 'Play'
        btn('play').disabled = !n
        btn('prev').disabled = !cube.getHistory().length || !!current
        btn('next').disabled = index === n || !!current
        btn('first').disabled = !index && !current
        btn('solve').disabled = cube.busy || cube.isSolved()
        get('.cube-count').textContent = n ? index + ' / ' + n : 'Ready'
        if (lastSteps !== steps || lastLength !== n) {
            track.replaceChildren()
            steps.forEach(({ move }, i) => {
                const b = document.createElement('button')
                b.textContent = move.replace("'", '′')
                b.title = 'Go to move ' + (i + 1) + ' · ' + describe(move)
                b.onclick = () => cube.seek(i + 1)
                track.append(b)
            })
            lastSteps = steps
            lastLength = n
        }
        const focus =
            current && steps[index]?.move === current
                ? index
                : Math.max(0, index - 1)
        Array.from(track.children).forEach(
            (b, i) =>
                (b.className =
                    i === focus && (index || current)
                        ? 'selected'
                        : i < index
                          ? 'done'
                          : ''),
        )
        const selected = track.querySelector<HTMLElement>('.selected')
        if (!selected) track.scrollLeft = 0
        if (selected)
            track.scrollLeft =
                selected.offsetLeft -
                track.clientWidth / 2 +
                selected.clientWidth / 2
        const upcoming = steps[index]?.move
        const cue = get('.cube-cue')
        cue.textContent =
            upcoming && !current
                ? 'Next   ' +
                  upcoming.replace("'", '′') +
                  '   ' +
                  (upcoming.endsWith("'")
                      ? '↶'
                      : upcoming.endsWith('2')
                        ? '180°'
                        : '↷')
                : ''
        guide.update()
        const step = steps[focus]
        info.textContent = step
            ? step.description || describe(current || step.move)
            : 'Drag a square to turn a layer. Drag outside the cube to look around.'
    }
    function showPanel(open: boolean) {
        get('.cube-player').hidden = !open
        btn('collapse').textContent = open ? '−' : '+'
        btn('collapse').setAttribute('aria-expanded', String(open))
    }
    btn('collapse').onclick = () => showPanel(get('.cube-player').hidden)
    btn('help').onclick = () => {
        const help = get('.cube-help')
        help.hidden = !help.hidden
        btn('help').setAttribute('aria-expanded', String(!help.hidden))
    }
    btn('labels').onclick = () =>
        btn('labels').setAttribute('aria-pressed', String(view.toggleLabels()))
    btn('home').onclick = () => {
        controls.reset()
        layout()
    }
    btn('repeat').onclick = () => {
        cube.repeat = !cube.repeat
        btn('repeat').setAttribute('aria-pressed', String(cube.repeat))
    }
    btn('reset').onclick = () => cube.reset()
    btn('scramble').onclick = () => cube.scramble()
    btn('solve').onclick = async () => {
        showPanel(true)
        const start = cube.getHistory().join(' ')
        display('Finding a solution…')
        try {
            const moves = await cube.solve()
            if (start !== cube.getHistory().join(' ') || cube.busy) return
            input.value = moves.join(' ')
            void cube.sequence(moves)
        } catch (err) {
            display(err)
        }
    }
    btn('lesson').onclick = () => {
        showPanel(true)
        input.value = lesson.map((s) => s.move).join(' ')
        void cube.demonstrate(lesson, {
            moveDuration: 850,
            pauseBetweenMoves: 1400,
        })
    }
    get('form').onsubmit = (e) => {
        e.preventDefault()
        try {
            const moves = parse(input.value)
            if (!moves.length) throw Error('Enter an algorithm first.')
            void cube.sequence(moves)
            input.blur()
        } catch (err) {
            display(err)
        }
    }
    const play = () => (cube.playing ? cube.pause() : cube.play())
    btn('play').onclick = play
    const back = () => (cube.guided ? guide.previous() : cube.undo())
    const forward = () => (cube.guided ? guide.next() : cube.redo())
    btn('prev').onclick = () => back()
    btn('next').onclick = () => forward()
    btn('first').onclick = () => cube.seek(0)
    window.addEventListener('keydown', (e) => {
        if (!controls.enabled || e.altKey || e.defaultPrevented) return
        if (
            e.target instanceof HTMLElement &&
            (e.target.isContentEditable ||
                e.target.closest('select,input,textarea,button,a'))
        )
            return
        const key = e.key.toLowerCase()
        if (e.ctrlKey || e.metaKey) {
            if (key === 'z' && !e.shiftKey) back()
            else if (key === 'y' || (key === 'z' && e.shiftKey)) forward()
            else return
        } else if (key === 'home') btn('home').click()
        else if (key === ' ') {
            if (!e.repeat) void play()
        } else if (key === '[') back()
        else if (key === ']') forward()
        else if (key.startsWith('arrow')) {
            const s = new Spherical().setFromVector3(camera.position)
            s.theta +=
                key === 'arrowleft' ? -0.13 : key === 'arrowright' ? 0.13 : 0
            s.phi += key === 'arrowup' ? -0.13 : key === 'arrowdown' ? 0.13 : 0
            camera.position.copy(new Vector3().setFromSpherical(s.makeSafe()))
            controls.update()
        } else {
            const face = 'xyz'.includes(key) ? key : key.toUpperCase()
            if (!turns[face]) return
            if (!e.repeat && cube.canTurn)
                void cube.move(face + (e.shiftKey ? "'" : ''))
        }
        e.preventDefault()
    })
    cube.change()
    try {
        const setup = parse(params.get('setup') || '')
        if (params.has('scramble'))
            setup.push(...randomMoves(Number(params.get('scramble'))))
        const moves = parse(params.get('algorithm') || '')
        if (setup.length) cube.setState({ version: 1, moves: setup })
        const method = params.get('tutorial')
        if (method === 'sheet' || method === 'beginner') {
            const chapter = Number(params.get('stage')) - 1
            guide.open(
                method,
                Number.isInteger(chapter) && chapter >= 0 && chapter < 7
                    ? chapter
                    : 0,
            )
        } else if (moves.length) {
            input.value = moves.join(' ')
            cube.load(moves.map((move) => ({ move })))
            if (params.get('autoplay') === 'true') void cube.play()
        }
    } catch (err) {
        display(err)
    }
}
