import * as THREE from 'three'
import type { Marker } from './markers'

export function markerView(
    scene: THREE.Scene,
    camera: THREE.Camera,
    canvas: HTMLCanvasElement,
) {
    const layer = new THREE.Group()
    scene.add(layer)
    const ring = new THREE.RingGeometry(0.95, 1, 64)
    const pin = new THREE.OctahedronGeometry(0.19)
    const line = new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8)
    const arrow = new THREE.ConeGeometry(0.13, 0.34, 12)
    const active = new THREE.MeshBasicMaterial({
        color: 0xffb842,
        side: THREE.DoubleSide,
    })
    const normal = new THREE.MeshBasicMaterial({
        color: 0x38e4eb,
        side: THREE.DoubleSide,
    })

    function render(markers: Marker[], selected?: Marker) {
        layer.clear()
        for (const m of markers) {
            const material = m === selected ? active : normal
            const group = new THREE.Group()
            const circle = new THREE.Mesh(ring, material)
            circle.rotation.x = -Math.PI / 2
            circle.scale.setScalar(m.radius)
            const diamond = new THREE.Mesh(pin, material)
            diamond.position.y = 0.72
            const stem = new THREE.Mesh(line, material)
            stem.position.y = 0.31
            const tip = new THREE.Mesh(arrow, material)
            tip.rotation.x = -Math.PI / 2
            const facing = new THREE.Group()
            facing.position.y = 0.72
            facing.rotation.x = THREE.MathUtils.degToRad(m.pitch)
            tip.position.z = -0.38
            facing.add(tip)
            group.add(circle, stem, diamond, facing)
            group.rotation.y = THREE.MathUtils.degToRad(m.yaw)
            group.position.set(m.x, m.y + 0.035, m.z)
            group.userData.markerId = m.id
            layer.add(group)
        }
    }

    function pick(event: MouseEvent, placing: boolean) {
        const rect = canvas.getBoundingClientRect()
        const ray = new THREE.Raycaster()
        ray.setFromCamera(
            new THREE.Vector2(
                (2 * (event.clientX - rect.left)) / rect.width - 1,
                1 - (2 * (event.clientY - rect.top)) / rect.height,
            ),
            camera,
        )
        const meshes: THREE.Mesh[] = []
        scene.traverseVisible((obj) => {
            if (
                obj instanceof THREE.Mesh &&
                obj.material.visible !== false &&
                !(placing && obj.parent?.userData.markerId)
            )
                meshes.push(obj)
        })
        const hit = ray.intersectObjects(meshes, false)[0]
        if (!hit) return
        const id = hit.object.parent?.userData.markerId
        const normal = hit.face?.normal
            .clone()
            .applyNormalMatrix(
                new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld),
            )
        return { id, point: hit.point, walkable: normal && normal.y >= 0.7 }
    }
    return { render, pick }
}
