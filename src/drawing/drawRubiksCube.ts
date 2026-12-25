import type * as THREE from 'three'
import type { ThreeJSDrawing } from '../types'
import { CubeController } from './rubiks/controller'
import { CubeView } from './rubiks/view'
import { panel } from './rubiks/panel'

function drawRubiksCube(scene: THREE.Scene, drawing: ThreeJSDrawing) {
    const { camera, controls, renderer } = drawing.data
    const canvas = renderer.domElement
    const view = new CubeView(scene, camera, canvas)
    const cube = new CubeController(view)
    view.bind(cube, controls)
    panel(cube, view, renderer, camera, controls)
    drawing.data.cube = cube
    Object.assign(window, { cube })
}

export const rubiksCubeDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawRubiksCube, dataSrc: null }],
    sceneConfig: { startPosition: { x: 4.4, y: 3.7, z: 6.4 } },
    animationCallback(
        _renderer: THREE.WebGLRenderer,
        timestamp: number,
        drawing: ThreeJSDrawing,
    ) {
        const data = drawing.data
        const elapsed = timestamp - (data.previousFrame ?? timestamp)
        data.previousFrame = timestamp
        data.cube.tick(Math.min(100, elapsed))
    },
    data: {},
}
