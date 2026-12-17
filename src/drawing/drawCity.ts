import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { PhysicsConfig } from '../config/collisionManager'
import { instantiateCollision } from '../config/instantiateCollision'
import { enableWalking, updateOutdoorWalking } from '../config/walkingControls'
import type { ThreeJSDrawing } from '../types'

// Mesh IDs in the Sketchfab export. Individual meshes can span several blocks.
const streets = ['Object_4', 'Object_5', 'Object_6', 'Object_7']
const sidewalks = [
    'Object_58',
    'Object_81',
    'Object_227',
    'Object_231',
    'Object_232',
]
const obstacles = ['Object_59', 'Object_124', 'Object_205']

function addCredits(parent: HTMLElement) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Credits'
    button.setAttribute('aria-haspopup', 'dialog')
    button.style.cssText =
        'position:absolute;top:12px;left:12px;z-index:10;padding:8px 14px;background:#172134;color:white;border:1px solid white;border-radius:6px;cursor:pointer'
    const dialog = document.createElement('dialog')
    dialog.setAttribute('aria-labelledby', 'city-credits')
    dialog.style.cssText =
        'max-width:min(26rem,80vw);box-sizing:border-box;padding:24px;border:0;border-radius:12px;background:white;color:#172134;line-height:1.5'
    dialog.innerHTML = `
        <h2 id="city-credits" style="margin:0">City credits</h2>
        <p><strong>3D environment</strong><br>
        <a href="https://sketchfab.com/3d-models/full-gameready-city-buildings-retextured-5fad2351e34f4c069a2eec45cce0824c">Full Gameready City Buildings [retextured]</a>
        by <a href="https://sketchfab.com/mortalityrexotable">mortalityrexotable</a>.
        Original model by <a href="https://sketchfab.com/abhayexe">abhayexe</a>.</p>
        <p>Licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        This scene repositions the model and adjusts the concrete tower material at runtime.</p>
        <p><strong>Interactive scene</strong><br>Three.js implementation, navigation and collision detection by Darren MacKenzie.</p>
        <form method="dialog"><button autofocus>Close</button></form>`
    for (const link of dialog.querySelectorAll('a')) {
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.style.color = '#16569b'
    }
    // Keep the walking shortcuts from consuming dialog navigation.
    for (const element of [button, dialog]) {
        element.addEventListener('keydown', (event) => event.stopPropagation())
    }
    button.addEventListener('click', () => dialog.showModal())
    parent.append(button, dialog)
    return dialog
}

function wallBoxes(mesh: THREE.Mesh, boxes: THREE.Box3[]) {
    const geometry = mesh.geometry
    const count = geometry.index?.count ?? geometry.attributes.position.count
    const face = new THREE.Triangle()
    const normal = new THREE.Vector3()
    for (let i = 0; i < count; i += 3) {
        mesh.getVertexPosition(
            geometry.index?.getX(i) ?? i,
            face.a,
        ).applyMatrix4(mesh.matrixWorld)
        mesh.getVertexPosition(
            geometry.index?.getX(i + 1) ?? i + 1,
            face.b,
        ).applyMatrix4(mesh.matrixWorld)
        mesh.getVertexPosition(
            geometry.index?.getX(i + 2) ?? i + 2,
            face.c,
        ).applyMatrix4(mesh.matrixWorld)
        if (Math.abs(face.getNormal(normal).y) > 0.5) continue
        boxes.push(new THREE.Box3().setFromPoints([face.a, face.b, face.c]))
    }
}

async function drawCity(scene: THREE.Scene, drawing: ThreeJSDrawing) {
    const { controls, camera, renderer } = drawing.data
    const parent = renderer.domElement.parentElement
    drawing.data.credits = addCredits(parent)
    const status = document.createElement('div')
    status.setAttribute('role', 'status')
    status.style.cssText =
        'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);padding:10px 16px;border-radius:6px;background:#172134;color:white'
    status.textContent = 'Loading City…'
    parent.append(status)

    // Avoid a redirect through Chalice for each of the 101 texture files.
    const url = /^(www\.)?darrenmackenzie\.com$/.test(location.hostname)
        ? 'https://darrenmackenzie-chalice-bucket.s3.us-east-1.amazonaws.com/scripts/threejs/imagery/city/scene.gltf'
        : './imagery/city/scene.gltf'
    let model: THREE.Group
    try {
        model = (await new GLTFLoader().loadAsync(url)).scene
    } catch (error) {
        status.textContent =
            'City could not load. Reload the page to try again.'
        console.error('City model failed to load', error)
        return
    }
    status.remove()
    const center = new THREE.Box3()
        .setFromObject(model)
        .getCenter(new THREE.Vector3())
    const ground: THREE.Mesh[] = []
    const bounds = new THREE.Box3()
    for (const name of [...streets, ...sidewalks]) {
        const mesh = model.getObjectByName(name)
        if (!(mesh instanceof THREE.Mesh)) continue
        mesh.userData.isGround = true
        ground.push(mesh)
        bounds.expandByObject(mesh)
    }
    model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z))
    model.updateMatrixWorld(true)
    // This export gives the concrete towers a perfectly reflective metal
    // surface. Without an environment map their facades render black.
    const tower = model.getObjectByName('Object_18')
    if (
        tower instanceof THREE.Mesh &&
        tower.material.name === 'Concrete_u2SEBuild7_1_5'
    ) {
        tower.material.metalness = 0
        tower.material.roughness = 0.8
    }
    const sun = new THREE.DirectionalLight(0xfff0d6, 2)
    sun.position.set(35, 60, 25)
    scene.add(model, sun, new THREE.HemisphereLight(0xffffff, 0xb2b9cb, 1.8))

    if (!controls) return
    if (typeof controls.lock !== 'function') {
        controls.maxPolarAngle = Math.PI * 0.49
        return
    }

    drawing.data.worldMeshes = ground
    for (const name of obstacles) {
        const mesh = model.getObjectByName(name)
        if (mesh instanceof THREE.Mesh)
            wallBoxes(mesh, drawing.data.staticBoxes)
    }
    instantiateCollision(drawing, 0)
    const ray = new THREE.Raycaster(
        new THREE.Vector3(-20, 5, 0),
        new THREE.Vector3(0, -1, 0),
    )
    const streetY = ray.intersectObjects(ground, false)[0]?.point.y ?? 0
    camera.position.set(-20, streetY + PhysicsConfig.PLAYER_SIZE, 0)
    camera.lookAt(0, camera.position.y, 0)
    enableWalking(drawing)
}

export const cityDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawCity, dataSrc: null }],
    eventListeners: {},
    animationCallback: (
        _renderer: THREE.WebGLRenderer,
        _timestamp: number,
        drawing: ThreeJSDrawing,
    ) => {
        if (drawing.data.collision && !drawing.data.credits.open)
            updateOutdoorWalking(drawing)
    },
    data: {
        staticBoxes: [],
        movingMeshes: [],
        worldMeshes: [],
        collision: null,
    },
    sceneConfig: {
        startPosition: { x: 72, y: 88, z: 102 },
        lookAt: { x: 0, y: 7, z: 0 },
        background: 0xbad9ef,
        clippingPlane: 600,
    },
}
