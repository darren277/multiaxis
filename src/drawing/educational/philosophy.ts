import * as THREE from 'three'
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import fontData from 'three/examples/fonts/helvetiker_regular.typeface.json'

// Zero-based columns. Omitted slots stay empty.
export const philosophyRows: Record<number, string>[] = [
    { 3: 'Sophists', 7: 'Presocratics', 9: 'Heraclitus' },
    { 3: 'Socrates' },
    { 3: 'Plato', 8: 'Jesus' },
    { 3: 'Aristotle', 7: 'Philo' },
    { 2: 'Epicurus', 3: 'Stoics', 4: 'Skeptics', 6: 'Avicenna', 7: 'Plotinus' },
    { 6: 'Averroes', 8: 'Augustine' },
    { 3: 'Modern Science', 8: 'Scholastics' },
    { 7: 'Aquinas' },
    { 2: 'Locke', 6: 'Descartes', 8: 'Eastern Philosophy' },
    { 2: 'Berkeley', 3: 'Hume', 6: 'Spinoza' },
    { 6: 'Leibniz' },
    { 6: 'Kant' },
    { 0: 'Frege', 2: 'Transcendentalism', 6: 'Hegel', 8: 'Schopenhauer' },
    {
        0: 'Russell',
        2: 'Peirce',
        3: 'Saussure',
        4: 'Marx',
        6: 'Phenomenology',
        8: 'Nietzsche',
        9: 'Kierkegaard',
    },
    {
        0: 'Wittgenstein',
        2: 'James',
        3: 'Structuralism',
        4: 'Gramsci',
        5: 'Frankfurt School',
        7: 'Heidegger',
    },
    {
        0: 'Ordinary Language Philosophy',
        5: 'Poststructuralism',
        8: 'Existentialism',
    },
    { 1: 'Logical Positivism', 6: 'Feminist Epistemology' },
    { 2: 'Quine' },
]
const schools = new Set([
    'Sophists',
    'Presocratics',
    'Stoics',
    'Skeptics',
    'Modern Science',
    'Scholastics',
    'Eastern Philosophy',
    'Transcendentalism',
    'Phenomenology',
    'Structuralism',
    'Frankfurt School',
    'Ordinary Language Philosophy',
    'Poststructuralism',
    'Existentialism',
    'Logical Positivism',
    'Feminist Epistemology',
])
export const influences: Record<string, string[]> = {
    Sophists: ['Socrates'],
    Socrates: ['Plato'],
    Presocratics: ['Heraclitus', 'Plato'],
    Plato: ['Aristotle', 'Philo'],
    Aristotle: ['Locke', 'Epicurus', 'Stoics', 'Skeptics', 'Avicenna'],
    Avicenna: ['Averroes'],
    'Modern Science': ['Locke', 'Descartes', 'Hume', 'Berkeley'],
    Jesus: ['Augustine', 'Kierkegaard'],
    Philo: ['Plotinus'],
    Plotinus: ['Augustine'],
    Augustine: ['Scholastics'],
    Scholastics: ['Aquinas'],
    Aquinas: ['Descartes'],
    Skeptics: ['Descartes'],
    Descartes: ['Spinoza'],
    Spinoza: ['Leibniz'],
    'Eastern Philosophy': ['Schopenhauer'],
    Hume: ['Kant'],
    Leibniz: ['Kant'],
    Kant: ['Frege', 'Transcendentalism', 'Hegel', 'Schopenhauer'],
    Schopenhauer: ['Nietzsche'],
    Heraclitus: ['Nietzsche'],
    Hegel: ['Marx', 'Phenomenology'],
    Marx: ['Gramsci', 'Frankfurt School'],
    Phenomenology: ['Heidegger'],
    Nietzsche: ['Heidegger'],
    Structuralism: ['Poststructuralism'],
    Heidegger: ['Existentialism'],
    Kierkegaard: ['Existentialism'],
    Existentialism: ['Feminist Epistemology'],
    Poststructuralism: ['Feminist Epistemology'],
    Transcendentalism: ['Peirce'],
    Peirce: ['Saussure', 'James'],
    Saussure: ['Structuralism'],
    Locke: ['Russell'],
    Frege: ['Russell'],
    Russell: ['Wittgenstein'],
    Wittgenstein: ['Ordinary Language Philosophy', 'Logical Positivism'],
    'Logical Positivism': ['Quine'],
    James: ['Quine'],
}
const font = new FontLoader().parse(fontData)
export function philosophySlides() {
    const side = new THREE.MeshStandardMaterial({ color: 0x376587 })
    return philosophyRows.map((row) =>
        Object.entries(row).map(([slot, name]) => {
            const group = new THREE.Group()
            group.name = name
            group.userData.slot = Number(slot)
            if (name === 'Jesus')
                group.userData.lanes = { Augustine: 8.5, Kierkegaard: 9.52 }
            if (name === 'Heraclitus') group.userData.lanes = { Nietzsche: 8.7 }
            if (name === 'Aristotle') group.userData.lanes = { Locke: 1.5 }
            if (name === 'Modern Science')
                group.userData.lanes = { Descartes: 5, Berkeley: 2.58 }
            if (name === 'Skeptics') group.userData.lanes = { Descartes: 5.72 }
            if (name === 'James') group.userData.lanes = { Quine: 2 }
            if (name === 'Locke') group.userData.lanes = { Russell: -0.5 }
            group.userData.links = influences[name] ?? []
            const face = new THREE.MeshBasicMaterial({
                color: schools.has(name) ? 0x69e3d4 : 0xfff3da,
            })
            const lines =
                name.length > 13 && name.includes(' ')
                    ? [
                          name.slice(0, name.lastIndexOf(' ')),
                          name.slice(name.lastIndexOf(' ') + 1),
                      ]
                    : [name]
            lines.forEach((line, i) => {
                const geometry = new TextGeometry(line, {
                    font,
                    size: 0.7,
                    depth: 0.14,
                    curveSegments: 5,
                    bevelEnabled: false,
                })
                geometry.center()
                const text = new THREE.Mesh(geometry, [face, side])
                text.position.y = -i * 1.02
                group.add(text)
            })
            const width = new THREE.Box3()
                .setFromObject(group)
                .getSize(new THREE.Vector3()).x
            group.scale.setScalar(Math.min(1, 6.7 / width))
            return group
        }),
    )
}
