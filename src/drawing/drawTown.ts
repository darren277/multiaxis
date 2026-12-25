import { drawHouses } from './reusables/drawHouse'
import { drawSun } from './reusables/drawLights'
import { createPerlinGrassTexture } from './reusables/drawGround'
import * as THREE from 'three'
import {
    setupOutdoorWalking,
    updateOutdoorWalking,
} from '../config/walkingControls'
import { ThreeJSDrawing } from '../types'

function drawTown(scene: THREE.Scene, threejsDrawing: ThreeJSDrawing) {
    const floorGeometry = new THREE.PlaneGeometry(200, 200)
    //const floor = new Mesh(floorGeometry, grassMaterial);
    //const floor = new Mesh(floorGeometry, new MeshStandardMaterial({map: createGrassTexture()}));
    threejsDrawing.data.floor = new THREE.Mesh(
        floorGeometry,
        new THREE.MeshStandardMaterial({ map: createPerlinGrassTexture() }),
    )
    ;(threejsDrawing.data.floor as THREE.Mesh).userData.isGround = true
    if (!threejsDrawing.data.worldMeshes) {
        threejsDrawing.data.worldMeshes = []
    }
    threejsDrawing.data.worldMeshes.push(
        threejsDrawing.data.floor as THREE.Object3D,
    )
    ;(threejsDrawing.data.floor as THREE.Mesh).rotation.x = -Math.PI / 2
    ;(threejsDrawing.data.floor as THREE.Mesh).receiveShadow = true

    scene.add(threejsDrawing.data.floor as THREE.Object3D)

    // Add basic lights
    //drawBasicLights(scene);
    drawSun(scene, threejsDrawing)

    drawHouses(scene)

    scene.updateMatrixWorld(true)

    // Face the houses from the open end of Main Street.
    setupOutdoorWalking(threejsDrawing, 15)
}

function animateTown(
    renderer: THREE.WebGLRenderer,
    timestamp: number,
    threejsDrawing: ThreeJSDrawing,
    camera: THREE.Camera,
) {
    updateOutdoorWalking(threejsDrawing)
}

const townDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawTown, dataSrc: null }],
    animationCallback: animateTown,
    data: {
        staticBoxes: [],
        movingMeshes: [],
        obstacleBoxes: [],
        worldMeshes: [],
        collision: null,
        keyManager: null,
    },
    sceneConfig: {
        startPosition: { x: 0, y: 10, z: 0 },
        lookAt: { x: 0, y: 10, z: 10 },
    },
}

export { townDrawing, drawTown, animateTown, animateTown as animationCallback }
