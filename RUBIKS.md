# Rubik’s cube

Open `/threejs/rubiks`. The blue face starts at the front, white on top and red on the right. Labels identify fixed directions in the scene. Orbiting only changes the camera. A whole-cube turn moves the pieces into new positions relative to those directions.

## Controls

| Input | Result |
| --- | --- |
| Drag a square on the cube | Turn a row or column. Release a short drag to cancel, or drag farther for a half-turn. |
| Drag the background, right-drag, or press the arrow keys | Orbit the view |
| Wheel, Home, double-click background | Zoom, restore the view, restore the view |
| U D L R F B | Clockwise turn as seen looking straight at the named face |
| M E S | Middle layers turning like L, D and F respectively |
| X Y Z | Whole-cube turns like R, U and F respectively |
| Shift + a move key | Reverse the turn |
| Ctrl or Command + Z, Ctrl or Command + Y | Undo, redo |
| Space, [ and ] | Play or pause at a turn boundary, step back, step forward |

Use the algorithm field for moves such as `R U R' U'`. A prime reverses the turn and 2 gives a half-turn. Spaces, underscores and commas separate moves. Lowercase face letters still mean single layers. Wide turns and parenthesized repeats are not part of this notation.

**Learn R U R′ U′** starts an annotated four-turn demonstration from the current position. Click a move in the strip to see the state just after it. **Loop** restores the starting position on every pass. To apply six consecutive cycles without resetting between cycles, use the JavaScript example below.

**Scramble** applies 25 random turns to the current cube. **Solve** generates and plays a solution. The solver loads on demand. The controller checks the proposed solution and uses the inverse history when shorter or if the returned moves do not solve the cube. Solutions need not be shortest.

## JavaScript

After the scene loads, use `window.cube` in the browser console or a lesson script.

```js
const c = window.cube
c.reset()
await c.move('R')
await c.pause(600)
await c.move("R'")
await c.sequence("R U R' U' ".repeat(6), {
    moveDuration: 500,
    pauseBetweenMoves: 250,
})
console.log(c.isSolved()) // true
```

Use an annotated sequence for a walkthrough. Durations are in milliseconds at speed 1.

```js
c.speed = 0.75
await c.demonstrate([
    { move: 'R', description: 'Lift the front-right column.' },
    { move: "R'", description: 'Return it to its starting position.' },
], { moveDuration: 800, pauseBetweenMoves: 1200 })
```

Snapshots contain the legal turns from the solved position, including slice and whole-cube moves. Serialize them as JSON. They omit camera position and partial turns. A transition undoes the source back to the common history and then applies the target suffix.

```js
c.reset()
await c.sequence('R U')
const a = c.getState()
await c.sequence("F2 D'")
const b = c.getState()
c.setState(a)
await c.sequence(c.pathTo(b))
const solution = await c.solve()
await c.sequence(solution)
```

Use `c.load([{move:'F'}, {move:'U'}])` to prepare a sequence without playing. Call `c.play()`, `c.pause()`, `c.seek(0)`, `c.undo()` or `c.redo()` for transport. Turn indices count completed moves. Read `c.getHistory()` for the complete path. Use `c.repeat = true` for looping. Await sequences before starting another one. Replacing or seeking a sequence interrupts it and settles its pending playback promise.

## Sharing a demonstration

**Share** copies a replay URL with the starting position, moves and speed. Custom text and timing options stay in the script. Recipients press Play unless the URL includes `autoplay=true`.

- `/threejs/rubiks?algorithm=R_U_R%27_U%27&speed=0.5&autoplay=true`
- `/threejs/rubiks?setup=R_U&algorithm=U%27_R%27`
- `/threejs/rubiks?scramble=25` generates a fresh scramble at each load. Share the resulting position for a repeatable link.

The existing Rollup build emits the cube and solver as separate chunks. Deploy the new entry file and its chunks together.

## Guided solves

Choose **Tutorial** on a scrambled cube to learn from that position. A solved cube opens a repeatable practice scramble. Each stage shows the goal, a highlighted layer, the current algorithm, an explanation before each turn and a checkpoint. Choose **Step** for one turn or **Play** to run the current stage. Inspect the underside by dragging the cube during a lesson. Use **Home** to return to the reference view. **Exit** and **Finish** restore the original cube and history.

Both routes build the white cross and corners underneath, then solve the middle edges and make the yellow cross. The sheet starts with white on top and asks for a flip before the middle layer. The tutorial keeps yellow up from the first layer so the two routes share a common start.

| Stage | Beginner | Cheat sheet |
|---|---|---|
| 5 | Match yellow edges to centres | Turn all yellow corners upward |
| 6 | Put corners in the correct slots | Cycle corners while keeping yellow up |
| 7 | Twist individual corners | Exchange the last edges with middle-slice turns |

The sheet uses `i` for inverse. The player uses primes, and `Ui2` becomes `U2`. With clockwise turns defined facing the named side, the verified left insertion is `U' L' U L U F U' F'`. Opposite edge swaps use a single final `M2`. The adjacent-swap pattern includes a final `U` for alignment.

Use `?tutorial=beginner` or `?tutorial=sheet&stage=5`. Add `setup` for a particular position. Share captures the starting scramble and selected stage. Switching methods reconstructs the start of the corresponding stage from the same scramble. The last three stages have different prerequisites.

For scripted lessons, import `tutorial` from `src/drawing/rubiks/tutorial.ts`. Call `tutorial(cube.getHistory(), 'beginner')` or `tutorial(cube.getHistory(), 'sheet')` to get seven stages with goals, checks and annotated turns. Already-completed stages may have no turns.
