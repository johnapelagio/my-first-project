# Neon Stack

A self-contained, neon-styled falling-block puzzle game built with HTML, CSS, and vanilla JavaScript. It needs no build step, external library, account, or paid service.

## Run the game

Open `index.html` in a modern browser. For a local server from this folder, run:

```powershell
python -m http.server 8000
```

Then open <http://localhost:8000>.

## How to play

Arrange the falling blocks into complete horizontal lines. Completed lines disappear and award points. Clearing multiple lines at once earns more points. Every ten cleared lines raises the level and increases the falling speed. The game ends when a new block cannot enter the board.

### Keyboard

- **Left / Right arrows:** move the block
- **Down arrow:** soft drop (one point per descended cell)
- **Up arrow:** rotate clockwise
- **Space:** hard drop (two points per descended cell)
- **P:** pause or resume

Use the on-screen buttons on touch devices. The game menu includes start, pause/resume, and restart. Use the speaker button to mute or enable synthesized sound effects. Your best score is saved in this browser's local storage.

## Files

- `index.html` — game layout and interface
- `style.css` — responsive neon arcade styling
- `script.js` — game logic, controls, sound, and local high score
