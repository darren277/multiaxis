import { appearancePanel } from './bookcaseStyle'
import { decorativeBooks } from './decorativeBooks'
import { bookHeight, installBookcases } from './bookcases'
import { spineLabels } from './spineLabels'
import type { Group } from '@tweenjs/tween.js'
import { shelfMotion } from './shelfMotion'
import { sortByLcc } from './lcc'
import { bookSearch } from './bookSearch'
import { GROUND_Y, PhysicsConfig } from '../../config/collisionManager'
import { mountCollectionPicker } from './collectionPicker'
import { physicalLayout } from './physicalLayout'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
    CSS2DObject,
    type CSS2DRenderer,
} from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import {
    sortAlphabeticallyByName,
    sortAlphabeticallyByAuthorSurname,
    sortByYear,
    sortByDewey,
    sortByWordCount,
    sortByPersonalRating,
} from './sortResources'
import { calculatePositionOfResource } from './calculatePosition'
import { onKeyDownWalking, onKeyUpWalking } from '../../config/walking'
import { drawRoom, animateRoom } from '../reusables/drawRoom'
import { ThreeJSDrawing } from '../../threejsDrawing'
import { Library, Resource } from './types'
import { instantiateCollision } from '../../config/instantiateCollision'

function createLights(scene: THREE.Scene) {
    // Ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7)
    scene.add(ambientLight)

    // Directional or point light
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.5)
    dirLight.position.set(10, 20, 10)
    scene.add(dirLight)
}

const library: Library = {
    bookcase: {
        width: 10,
        height: 10,
        depth: 0.5,
    },
    numberOfRows: 10,
    numberOfCases: 15,
    spaceBetweenRows: 10,
    spaceBetweenCases: 0,
    numberOfFloors: 1,
}

function toggle(
    options: HTMLElement,
    key: string,
    title: string,
    apply: (on: boolean) => void,
    defaultOn = true,
) {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = defaultOn
    try {
        const saved = localStorage.getItem(key)
        if (saved !== null) input.checked = saved === 'on'
    } catch {
        /* storage may be disabled */
    }
    input.onchange = () => {
        apply(input.checked)
        try {
            localStorage.setItem(key, input.checked ? 'on' : 'off')
        } catch {
            /* session only */
        }
        input.blur()
    }
    label.append(input, ' ' + title)
    options.append(label)
    apply(input.checked)
}

function decorationControls(
    scene: THREE.Scene,
    parent: HTMLElement,
    startX: number,
    startZ: number,
) {
    const panel = document.createElement('div')
    panel.hidden = true // Wait for the saved bookcase mode before generating geometry.
    panel.style.marginTop = '6px'
    const label = document.createElement('label')
    const range = document.createElement('input')
    range.type = 'range'
    range.min = '0'
    range.max = '100'
    range.value = '70'
    range.setAttribute('aria-label', 'Shelf occupancy')
    range.style.cssText =
        'display:block;width:100%;margin:5px 0 0;accent-color:#8ee5d1'
    const key = 'multiaxis.library.occupancy'
    try {
        range.value = localStorage.getItem(key) ?? '70'
    } catch {
        /* session only */
    }
    const value = document.createElement('span')
    label.append('Shelf occupancy · ', value, range)
    label.style.marginTop = '6px'
    let enabled = false
    let props: ReturnType<typeof decorativeBooks> | undefined
    let reserved: THREE.Vector3[] = []
    let dirty = true
    function update() {
        value.textContent = range.value + '%'
        const percent = enabled && !panel.hidden ? range.valueAsNumber : 0
        if (percent > 0 && dirty) {
            props ??= decorativeBooks(scene, library, startX, startZ)
            props.reserve(reserved)
            dirty = false
        }
        props?.occupancy(percent)
    }
    toggle(
        panel,
        'multiaxis.library.decorative',
        'Decorative books',
        (on) => {
            enabled = on
            label.style.display = on ? 'block' : 'none'
            update()
        },
        false,
    )
    range.oninput = update
    range.onchange = () => {
        try {
            localStorage.setItem(key, range.value)
        } catch {
            /* session only */
        }
    }
    panel.append(label)
    parent.append(panel)
    return {
        setLegacy(legacy: boolean) {
            panel.hidden = legacy
            update()
        },
        reserve(positions: THREE.Vector3[]) {
            reserved = positions
            dirty = true
            update()
        },
    }
}

function drawLibrary(scene: THREE.Scene, threejsDrawing: ThreeJSDrawing) {
    drawRoom(scene, threejsDrawing)
    const row1StartX = -70
    const row0StartZ = 0
    const switchMode = installBookcases(
        scene,
        threejsDrawing,
        library,
        row1StartX,
        row0StartZ,
    )
    const ui =
        document.getElementById('ui-container') ?? document.createElement('div')
    const mode = document.createElement('div')
    mode.style.cssText =
        'background:#172134;color:white;padding:6px 8px;border-radius:6px;font:13px system-ui'
    const appearance = appearancePanel(switchMode.setStyle)
    mode.append(appearance)
    const decoration = decorationControls(scene, mode, row1StartX, row0StartZ)
    toggle(
        mode,
        'multiaxis.library.legacy',
        'Legacy textured bookcases',
        (legacy) => {
            appearance.hidden = legacy
            if (legacy) appearance.open = false
            switchMode(legacy)
            decoration.setLegacy(legacy)
        },
        false,
    )
    for (const type of ['pointerdown', 'click', 'keydown', 'keyup'])
        mode.addEventListener(type, (event) => event.stopPropagation())
    ui.append(mode)

    // Create lights
    createLights(scene)

    // Draw the resources
    const camera = threejsDrawing.data.camera
    const renderer = threejsDrawing.data.renderer

    const labels = threejsDrawing.data.css2DRenderer as
        CSS2DRenderer | undefined
    if (labels) {
        const canvas = (renderer as THREE.WebGLRenderer).domElement
        Object.assign(labels.domElement.style, {
            position: 'absolute',
            inset: '0',
        })
        const resize = () =>
            labels.setSize(canvas.clientWidth, canvas.clientHeight)
        resize()
        new ResizeObserver(resize).observe(canvas)
    }

    // Complex enables walking immediately after calling drawLibrary.
    scene.updateMatrixWorld(true)
    instantiateCollision(threejsDrawing)

    let dispose: (() => number) | undefined
    return mountCollectionPicker(ui, (resources) => {
        const arrangement = dispose?.() ?? 0
        dispose = drawResources(
            scene,
            library,
            resources,
            row1StartX,
            row0StartZ,
            camera as THREE.Camera,
            renderer as THREE.WebGLRenderer,
            threejsDrawing.data.controls,
            () => threejsDrawing.data.collision?.resetMotion(),
            arrangement,
            ui,
            threejsDrawing.data.tweenGroup as Group | undefined,
            decoration.reserve,
        )
    })
}

const raycaster = new THREE.Raycaster()
const mouse = new THREE.Vector2()

function drawResources(
    scene: THREE.Scene,
    library: Library,
    resources: Resource[],
    row1StartX: number,
    row0StartZ: number,
    camera: THREE.Camera,
    renderer: THREE.WebGLRenderer,
    controls: any,
    resetMotion: () => void,
    arrangement: number,
    ui: HTMLElement,
    group: Group | undefined,
    reserve: (positions: THREE.Vector3[]) => void,
) {
    const motion = shelfMotion(group, library.bookcase.height)
    const canvas = renderer.domElement
    const labels = new Map<Resource, CSS2DObject>()
    let selected: Resource | undefined
    // Both halves of the case share one shelf address. Offset only the
    // geometry so the spine extends 0.16 units beyond each face.
    const depth = library.bookcase.depth
    const height = bookHeight(library)
    const geometry = new THREE.BoxGeometry(
        0.48,
        height - 0.01,
        2 * depth + 0.32,
    )
    geometry.translate(0, 0, -depth / 2)
    // One shared trim mesh for the page edges and foil bands on both spines.
    const trim = mergeGeometries([
        new THREE.BoxGeometry(0.38, height, 2 * depth + 0.19),
        ...[-0.61, -0.52, 0.31, 0.57].map((y) =>
            new THREE.BoxGeometry(0.487, 0.032, 2 * depth + 0.33).translate(
                0,
                y,
                0,
            ),
        ),
        new THREE.BoxGeometry(0.21, 0.075, 2 * depth + 0.33).translate(
            0,
            0.44,
            0,
        ),
    ])
    trim.translate(0, 0, -depth / 2)
    const foil = new THREE.MeshStandardMaterial({
        color: 0xffda92,
        roughness: 0.55,
    })
    const meshes = new Map<
        Resource,
        THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
    >()
    resources.forEach((resource) => {
        const book = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({
                color: resource.markerColor ?? 0x177366,
            }),
        )
        book.add(new THREE.Mesh(trim, foil))
        book.userData = { resource }
        scene.add(book)
        meshes.set(resource, book)
    })
    function addLabel(resource: Resource, book: THREE.Mesh) {
        const div = document.createElement('button')
        div.type = 'button'
        div.className = 'label'
        div.classList.toggle('selected-book', resource === selected)
        div.style.pointerEvents = 'auto'
        div.style.cursor = 'pointer'
        div.style.border = 'none'
        div.addEventListener('pointerdown', (event) => event.stopPropagation())
        div.addEventListener('click', (event) => {
            event.stopPropagation()
            showBook(resource)
            div.blur()
        })
        div.textContent = resource.name // plain text or truncate if long
        div.style.padding = '2px 6px'
        div.style.borderRadius = '4px'
        div.style.background = 'rgba(0,0,0,0.6)'
        div.style.color = '#fff'
        div.style.fontSize = '12px'
        div.style.whiteSpace = 'nowrap'

        const label = new CSS2DObject(div)
        label.position.y = 0.85
        book.add(label)
        labels.set(resource, label)
    }

    const print = spineLabels(scene, meshes, depth)
    const options = document.createElement('div')
    options.style.cssText =
        'display:flex;gap:14px;padding:7px 8px;background:#172134;color:white;font:13px system-ui;border-radius:6px;margin-top:5px'
    toggle(options, 'multiaxis.library.floating', 'Floating labels', (on) => {
        if (on) for (const [resource, book] of meshes) addLabel(resource, book)
        else {
            for (const label of labels.values()) label.removeFromParent()
            labels.clear()
        }
    })
    toggle(options, 'multiaxis.library.spines', 'Spine text', print.enable)

    function highlight(resource: Resource, active: boolean) {
        labels.get(resource)?.element.classList.toggle('selected-book', active)
        meshes.get(resource)!.material.emissive.setHex(active ? 0x185448 : 0)
    }

    const physical = physicalLayout(resources, library, row1StartX, row0StartZ)
    const arrangements = [
        ['Title (A–Z)', sortAlphabeticallyByName],
        ['Author surname (A–Z)', sortAlphabeticallyByAuthorSurname],
        ['Dewey Decimal', sortByDewey],
        ['Publication year (oldest first)', sortByYear],
        [
            'Personal rating (highest first)',
            (books: Resource[]) => sortByPersonalRating(books).reverse(),
        ],
        ['Word count (shortest first)', sortByWordCount],
        ['Physical', null],
        ['Library of Congress (LCC)', sortByLcc],
    ] as const
    const menu = document.createElement('label')
    menu.textContent = 'Arrange by '
    menu.style.cssText =
        'display:block;background:#172134;color:white;padding:8px;border-radius:6px'
    const select = document.createElement('select')
    for (const [title] of arrangements) {
        const option = document.createElement('option')
        option.textContent = title
        select.add(option)
    }
    select.selectedIndex = arrangement
    menu.append(select)
    const search = bookSearch(sortAlphabeticallyByName([...resources]), visit)
    ui.append(menu, options, search)

    function arrange(animate = false) {
        const destinations = new Map<THREE.Object3D, THREE.Vector3>()
        const sort = arrangements[select.selectedIndex][1]
        const sorted = sort ? sort([...resources]) : resources
        sorted.forEach((resource, i) => {
            const saved = sort ? undefined : physical.get(resource)
            const { x, y, z } =
                saved ??
                calculatePositionOfResource(
                    resource,
                    library,
                    row1StartX,
                    row0StartZ,
                    i,
                    sorted.length,
                )
            destinations.set(meshes.get(resource)!, new THREE.Vector3(x, y, z))
        })
        // Keep departures and arrivals clear until the last book is seated.
        const seats = [...destinations.values()]
        if (animate)
            reserve([
                ...seats,
                ...Array.from(meshes.values(), (mesh) => mesh.position.clone()),
            ])
        motion.arrange(destinations, animate, () => reserve(seats))
    }
    select.addEventListener('change', () => {
        arrange(true)
        select.blur()
    })
    arrange()

    // Older hosted templates have a partial overlay or none at all.
    const overlay =
        document.getElementById('resourceOverlay') ??
        document.createElement('div')
    if (!overlay.querySelector('#overlayCloseButton')) {
        overlay.id = 'resourceOverlay'
        overlay.setAttribute('role', 'region')
        overlay.setAttribute('aria-labelledby', 'overlayTitle')
        overlay.innerHTML =
            '<button type="button" class="close" id="overlayCloseButton" aria-label="Close book details">×</button><h2 id="overlayTitle"></h2><p id="overlayAuthorYear"></p><p id="overlayCatalog"></p><p id="overlayLocation"></p><div id="overlayBody"></div>'
        ui.append(overlay)
    }
    const locate = document.createElement('button')
    locate.type = 'button'
    locate.textContent = 'Go to book'
    locate.onclick = () => {
        locate.blur()
        if (selected) visit(selected)
    }
    overlay.append(locate)
    const stop = (event: Event) => event.stopPropagation()
    const events = ['pointerdown', 'click', 'keydown', 'keyup']
    for (const panel of [overlay, menu, options]) {
        for (const type of events) {
            panel.addEventListener(type, stop)
        }
    }
    overlay.querySelector<HTMLButtonElement>('#overlayCloseButton')!.onclick =
        () => {
            overlay.style.display = 'none'
            if (selected) highlight(selected, false)
            selected = undefined
        }

    const targets = Array.from(meshes.values())
    function pick(event: MouseEvent) {
        if (controls?.isLocked) {
            mouse.set(0, 0)
        } else {
            const rect = canvas.getBoundingClientRect()
            mouse.set(
                ((event.clientX - rect.left) / rect.width) * 2 - 1,
                1 - ((event.clientY - rect.top) / rect.height) * 2,
            )
        }
        raycaster.setFromCamera(mouse, camera)
        const hit = raycaster.intersectObjects(targets, false)[0]
        if (!hit) return
        event.stopPropagation()
        showBook(hit.object.userData.resource)
    }
    canvas.addEventListener('click', pick)

    // Replace only book-specific objects. Keep the room, camera and collision state.
    return () => {
        print.dispose()
        options.remove()
        motion.cancel()
        geometry.dispose()
        trim.dispose()
        foil.dispose()
        canvas.removeEventListener('click', pick)
        for (const type of events) overlay.removeEventListener(type, stop)
        overlay.style.display = 'none'
        overlay.querySelector<HTMLButtonElement>(
            '#overlayCloseButton',
        )!.onclick = null
        locate.remove()
        menu.remove()
        search.remove()
        for (const label of labels.values()) label.removeFromParent()
        for (const mesh of meshes.values()) {
            mesh.removeFromParent()
            mesh.material.dispose()
        }
        return select.selectedIndex
    }

    function visit(resource: Resource) {
        showBook(resource)
        // Visit the destination shelf even if the book is still in flight.
        const book = meshes.get(resource)!
        motion.finish(book)
        const target = book.getWorldPosition(new THREE.Vector3())
        resetMotion()
        // Keep the viewpoint in the aisle, including the last row near the wall.
        camera.position.set(
            target.x,
            GROUND_Y + PhysicsConfig.PLAYER_SIZE,
            target.z + 4,
        )
        camera.lookAt(target)
        if (controls?.target) {
            controls.target.copy(target)
            controls.update()
        }
        camera.updateMatrixWorld()
    }

    function showBook(resource: Resource) {
        if (controls?.isLocked) controls.unlock()
        if (selected) highlight(selected, false)
        selected = resource
        highlight(resource, true)
        overlay.querySelector('#overlayTitle')!.textContent = resource.name
        overlay.querySelector('#overlayAuthorYear')!.textContent = [
            resource.author,
            resource.year,
        ]
            .filter((value) => value != null && value !== '')
            .join(' · ')
        overlay.querySelector('#overlayCatalog')!.textContent = [
            resource.dewey && 'Dewey ' + resource.dewey,
            resource.lcc && 'LCC ' + resource.lcc,
            resource.personal_rating != null &&
                resource.personal_rating + '/10',
            resource.word_count != null &&
                resource.word_count.toLocaleString() + ' words',
        ]
            .filter(Boolean)
            .join(' · ')
        overlay.querySelector('#overlayLocation')!.textContent =
            'Physical location · ' +
            (physical.get(resource)?.address ?? 'No space available')
        overlay.querySelector('#overlayBody')!.textContent =
            resource.description || 'No description yet.'
        overlay.style.display = 'block'
        overlay.scrollTop = 0
    }
}

function drawLibraryRoom(scene: THREE.Scene, threejsDrawing: ThreeJSDrawing) {
    threejsDrawing.data.movingMeshes = []
    threejsDrawing.data.worldMeshes = []
    threejsDrawing.data.staticBoxes = []
    threejsDrawing.data.obstacleBoxes = []

    drawLibrary(scene, threejsDrawing)
}

const libraryDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawLibraryRoom, dataSrc: null }],
    eventListeners: {
        //'click': (event) => {},
        //'mousemove': (event) => {},
        keydown: (
            event: KeyboardEvent,
            stuff: { data: { keyManager: any } },
        ) => {
            const keyManager = stuff.data.keyManager
            onKeyDownWalking(event, keyManager)
        },
        keyup: (event: KeyboardEvent, stuff: { data: { keyManager: any } }) => {
            const keyManager = stuff.data.keyManager
            onKeyUpWalking(event, keyManager)
        },
    },
    animationCallback: (
        renderer: THREE.WebGLRenderer,
        timestamp: number,
        threejsDrawing: ThreeJSDrawing,
        camera: THREE.Camera,
    ) => {
        if (
            !threejsDrawing.data.staticBoxes ||
            !threejsDrawing.data.movingMeshes ||
            !threejsDrawing.data.worldMeshes
        ) {
            console.warn(
                'No static boxes, moving meshes, or world meshes found.',
            )
            return
        }
        animateRoom(renderer, timestamp, threejsDrawing, camera)
    },
    data: {
        collision: null,
        keyManager: null,
    },
    sceneConfig: {
        cssRendererEnabled: '2D',
        startPosition: { x: 0, y: 10, z: 0 },
        lookAt: { x: 0, y: 10, z: 10 },
    },
}

// TODO: Add a function for determining position based off of specific shelf attribute...
// For example, if you use a library inventory system that corresponds with actual physical bookshelves (or even boxes), you can specify which shelf each book (or other resource) is in...

export { libraryDrawing, drawLibrary }
