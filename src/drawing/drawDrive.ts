import * as THREE from 'three'
import { ThreeJSDrawing } from '../types'

type AmmoFactory = () => Promise<any>

function drawChassis(Ammo: any) {
    const chassisShape = new Ammo.btBoxShape(new Ammo.btVector3(1, 0.5, 2))
    const chassisTransform = new Ammo.btTransform()
    chassisTransform.setIdentity()
    chassisTransform.setOrigin(new Ammo.btVector3(0, 4, 0)) // start position

    const mass = 800
    const localInertia = new Ammo.btVector3(0, 0, 0)
    chassisShape.calculateLocalInertia(mass, localInertia)

    const motionState = new Ammo.btDefaultMotionState(chassisTransform)
    const rbInfo = new Ammo.btRigidBodyConstructionInfo(
        mass,
        motionState,
        chassisShape,
        localInertia,
    )
    const chassisBody = new Ammo.btRigidBody(rbInfo)

    chassisBody.setActivationState(4) // DISABLE_DEACTIVATION

    return {
        shape: chassisShape,
        transform: chassisTransform,
        mass: mass,
        localInertia: localInertia,
        motionState: motionState,
        rbInfo: rbInfo,
        chassisBody,
    }
}

function drawWheels(Ammo: any, vehicle: any) {
    const wheelDirectionCS0 = new Ammo.btVector3(0, -1, 0)
    const wheelAxleCS = new Ammo.btVector3(-1, 0, 0)
    const suspensionRestLength = 0.6
    const wheelRadius = 0.4
    const tuning = new Ammo.btVehicleTuning()

    // Mount at chassis mid-height so the suspension bears the weight.
    const mountY = 0

    // Front Left
    vehicle.addWheel(
        new Ammo.btVector3(-1, mountY, 1.5),
        wheelDirectionCS0,
        wheelAxleCS,
        suspensionRestLength,
        wheelRadius,
        tuning,
        true,
    )
    // Front Right
    vehicle.addWheel(
        new Ammo.btVector3(1, mountY, 1.5),
        wheelDirectionCS0,
        wheelAxleCS,
        suspensionRestLength,
        wheelRadius,
        tuning,
        true,
    )
    // Rear Left
    vehicle.addWheel(
        new Ammo.btVector3(-1, mountY, -1.5),
        wheelDirectionCS0,
        wheelAxleCS,
        suspensionRestLength,
        wheelRadius,
        tuning,
        false,
    )
    // Rear Right
    vehicle.addWheel(
        new Ammo.btVector3(1, mountY, -1.5),
        wheelDirectionCS0,
        wheelAxleCS,
        suspensionRestLength,
        wheelRadius,
        tuning,
        false,
    )
}

function updateVehicleGraphics(vehicle: any, carMesh: any) {
    const tm = vehicle.getChassisWorldTransform()
    const p = tm.getOrigin()
    const q = tm.getRotation()
    carMesh.position.set(p.x(), p.y(), p.z())
    carMesh.quaternion.set(q.x(), q.y(), q.z(), q.w())
}

/* Keyboard Controls */
let engineForce = 0
let steering = 0
const maxEngineForce = 2000
const maxSteering = 0.3

function animateCar(
    physicsWorld: any,
    carMesh: any,
    vehicle: any,
    deltaTime: number,
) {
    vehicle.applyEngineForce(engineForce, 2) // Rear Left
    vehicle.applyEngineForce(engineForce, 3) // Rear Right

    vehicle.setSteeringValue(steering, 0) // Front Left
    vehicle.setSteeringValue(steering, 1) // Front Right

    physicsWorld.stepSimulation(deltaTime, 10)

    // Update wheel transforms to apply physics and suspension forces
    const numWheels = vehicle.getNumWheels()
    for (let i = 0; i < numWheels; i++) {
        vehicle.updateWheelTransform(i, true) // true = interpolated
    }
    updateVehicleGraphics(vehicle, carMesh)
}

function drawGround(Ammo: any, scene: THREE.Scene, physicsWorld: any) {
    const groundShape = new Ammo.btBoxShape(new Ammo.btVector3(50, 0.5, 50))
    const groundTransform = new Ammo.btTransform()
    groundTransform.setIdentity()
    groundTransform.setOrigin(new Ammo.btVector3(0, -0.5, 0))
    const groundMotionState = new Ammo.btDefaultMotionState(groundTransform)
    const groundBody = new Ammo.btRigidBody(
        new Ammo.btRigidBodyConstructionInfo(
            0,
            groundMotionState,
            groundShape,
            new Ammo.btVector3(0, 0, 0),
        ),
    )
    physicsWorld.addRigidBody(groundBody)

    const groundGeo = new THREE.BoxGeometry(100, 1, 100)
    const groundMat = new THREE.MeshBasicMaterial({ color: 0x999999 })
    const groundMesh = new THREE.Mesh(groundGeo, groundMat)
    groundMesh.position.y = -0.5
    scene.add(groundMesh)
}

function drawCar(Ammo: any, physicsWorld: any) {
    const chassis = drawChassis(Ammo)
    const { chassisBody } = chassis

    physicsWorld.addRigidBody(chassisBody)

    const tuning = new Ammo.btVehicleTuning()
    const vehicleRayCaster = new Ammo.btDefaultVehicleRaycaster(physicsWorld)
    const vehicle = new Ammo.btRaycastVehicle(
        tuning,
        chassisBody,
        vehicleRayCaster,
    )
    vehicle.setCoordinateSystem(0, 1, 2) // right, up, forward

    physicsWorld.addAction(vehicle)

    drawWheels(Ammo, vehicle)

    const numWheels = vehicle.getNumWheels()
    for (let i = 0; i < numWheels; i++) {
        vehicle.updateWheelTransform(i, true) // true = interpolated transform
        const wi = vehicle.getWheelInfo(i)
        wi.set_m_frictionSlip(1.0) // tyres “stickier”
        wi.set_m_suspensionStiffness(20.0) // stiffer spring
        wi.set_m_wheelsDampingRelaxation(2.3) // damping (relaxation)
        wi.set_m_wheelsDampingCompression(4.4) // compression
    }

    return vehicle
}

async function drawDrive(scene: THREE.Scene, threejsDrawing: ThreeJSDrawing) {
    // The classic ammo.wasm.js script exposes a factory, not the physics API.
    const createAmmo = (window as Window & { Ammo?: AmmoFactory }).Ammo
    if (typeof createAmmo !== 'function') {
        throw new Error(
            'Drive requires ammo.wasm.js. Check that the script loaded.',
        )
    }
    const Ammo = await createAmmo()

    threejsDrawing.data.collisionConfiguration =
        new Ammo.btDefaultCollisionConfiguration()
    threejsDrawing.data.dispatcher = new Ammo.btCollisionDispatcher(
        threejsDrawing.data.collisionConfiguration,
    )
    threejsDrawing.data.broadphase = new Ammo.btDbvtBroadphase()
    threejsDrawing.data.solver = new Ammo.btSequentialImpulseConstraintSolver()
    threejsDrawing.data.physicsWorld = new Ammo.btDiscreteDynamicsWorld(
        threejsDrawing.data.dispatcher,
        threejsDrawing.data.broadphase,
        threejsDrawing.data.solver,
        threejsDrawing.data.collisionConfiguration,
    )

    /* add this line before you drop any rigid bodies/wheels in */
    ;(threejsDrawing.data.physicsWorld as any).setGravity(
        new Ammo.btVector3(0, -9.81, 0), // Bullet units = metres‑per‑second²
    )

    // Draw ground...
    drawGround(Ammo, scene, threejsDrawing.data.physicsWorld)

    // Draw car...
    const vehicle = drawCar(Ammo, threejsDrawing.data.physicsWorld)
    threejsDrawing.data.vehicle = vehicle

    const carGeo = new THREE.BoxGeometry(2, 1, 4)
    const carMat = new THREE.MeshBasicMaterial({ color: 0x00ff00 })
    const carMesh = new THREE.Mesh(carGeo, carMat)

    carMesh.position.set(0, 4, 0)
    carMesh.rotation.set(0, 0, 0)
    carMesh.castShadow = true
    carMesh.receiveShadow = true
    carMesh.scale.set(1, 1, 1)
    scene.add(carMesh)

    threejsDrawing.data.carMesh = carMesh

    scene.add(new THREE.AxesHelper(5))
}

const driveDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawDrive, dataSrc: null }],
    eventListeners: {
        //        click: (e, data) => {
        //            onClick(e, data.scene, data.camera, data.renderer, data.data);
        //        }
        keydown: (e: KeyboardEvent, data: any) => {
            // Prevent default action for certain keys
            if (
                e.key === 'w' ||
                e.key === 's' ||
                e.key === 'a' ||
                e.key === 'd' ||
                e.key === 'ArrowUp' ||
                e.key === 'ArrowDown' ||
                e.key === 'ArrowLeft' ||
                e.key === 'ArrowRight'
            ) {
                e.preventDefault()
            }
            switch (e.key) {
                case 'w':
                case 'ArrowUp':
                    engineForce = maxEngineForce
                    break
                case 's':
                case 'ArrowDown':
                    engineForce = -maxEngineForce
                    break
                case 'a':
                case 'ArrowLeft':
                    steering = maxSteering
                    break
                case 'd':
                case 'ArrowRight':
                    steering = -maxSteering
                    break
            }
        },
        keyup: (e: KeyboardEvent, data: any) => {
            if (
                e.key === 'w' ||
                e.key === 's' ||
                e.key === 'ArrowUp' ||
                e.key === 'ArrowDown'
            )
                engineForce = 0
            if (
                e.key === 'a' ||
                e.key === 'd' ||
                e.key === 'ArrowLeft' ||
                e.key === 'ArrowRight'
            )
                steering = 0
        },
    },
    animationCallback: (
        renderer: THREE.WebGLRenderer,
        timestamp: number,
        threejsDrawing: ThreeJSDrawing,
        camera: THREE.Camera,
    ) => {
        const data = threejsDrawing.data
        if (data) {
            const physicsWorld = data.physicsWorld
            if (!physicsWorld) {
                console.warn('No physics world available')
                return
            }
            const elapsed =
                (timestamp - (data.lastDriveFrame ?? timestamp)) / 1000
            data.lastDriveFrame = timestamp
            animateCar(
                physicsWorld,
                data.carMesh,
                data.vehicle,
                Math.min(elapsed, 0.1),
            )
        }
    },
    data: {},
    sceneConfig: {
        startPosition: { x: 0, y: 12, z: 18 },
    },
}

export { driveDrawing }
