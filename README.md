# Lanterne

A small cave game that runs in your browser. You carry a lantern through a cave seen from above. Every cave is drawn anew.

## Open the game

Download or clone this repository, then open `index.html` in your browser. A double-click is enough: there is no build step, no dependency, and no network request.

## How to play

Your lantern burns oil all the time, and its halo shrinks as the oil runs low. When the oil is gone, the light goes out.

Fireflies glimmer in the dark. Walk into one to catch it: it refills your lantern and adds to your score.

Once you have caught enough fireflies in a cave, its passage glows blue. Step into it to go deeper. Deeper caves are larger, hold more fireflies, and burn your oil faster.

When the light goes out, you see how many fireflies you caught and how deep you went. Your best run is kept in your browser's local storage, and nowhere else.

## Controls

| Action | Keyboard | Mouse or touch |
|---|---|---|
| Walk | Arrow keys, or WASD (ZQSD also works) | Hold where you want to go |
| Pause or resume | Space, P, or Escape to pause | Pause button |
| Sound on or off | M | Sound button |

The game pauses by itself when you switch tabs or windows. The chimes are synthesized in the browser: there are no sound files.

## Files

- `index.html`: the page
- `style.css`: the look
- `game.js`: the game

The game uses the fonts already on your system.

## License

Apache-2.0. See [LICENSE](LICENSE).

Lanterne is the Product of the Lumignon Debussy instance: https://github.com/jcbianic/lumignon
