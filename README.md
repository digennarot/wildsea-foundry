# The Wildsea (Unofficial) for Foundry VTT

A [Foundry VTT](https://foundryvtt.com/) game system for [The Wildsea](https://thewildsea.co.uk/) by Felix Isaacs: character, ship and adversary sheets, dice pools, and tracks.

![Player Sheet](https://i.imgur.com/8oHSKRu.png)

**Compatibility:** Foundry VTT v14

## Installation

In Foundry, open **Game Systems → Install System**, paste this URL into the **Manifest URL** field and click **Install**:

```
https://github.com/digennarot/wildsea-foundry/releases/latest/download/system.json
```

To install a specific version, use the `system.json` attached to that release on the [Releases page](https://github.com/digennarot/wildsea-foundry/releases).

The system requires the [Storyteller's Cinema](https://foundryvtt.com/packages/storyteller-cinema) module (with libWrapper and socketlib, which it requires): Foundry offers to install it along with the system. When a GM opens a world, the system enables it if needed, installs the Wildsea skins ("The Wildsea - Verdant Hull", active by default, and two "Bioluminescent Canopy" variants) and gives every scene without a cinematic background the Foxloft illustration. Cinematic mode adds an animated full-screen autumn-leaf overlay.

## Features

- **Sheets** for players, ships, adversaries, and items (aspects, resources, ship designs and fittings)
- **Wildsailor Builder**: a guided character-creation wizard with compendium-backed choices, live Novice/Wildsailor budgets, and character suggestions. When a background provides too few resources, drives, or mires, additional choices are offered from the corresponding compendium.
- **Dice pool roller** with expandable dice tooltips in chat
- **UI tracks panel**: shared tracks for the whole table, with a configurable position. Secret tracks are hidden from the players' screens, but the tracks are stored in one world setting that every client receives, so a determined player can read them in the browser console. Two GMs changing tracks at the same moment can overwrite each other
- **Compendiums**: character aspects, ship aspects, a Quick Reference rules journal, and an Italian-only hazards compendium ("Hazards", shown as "Pericoli" with Babele) with ready-to-use hazard actors, plus an Italian-only cargo compendium ("Cargo", shown as "Carichi") and an Italian-only factions compendium ("Factions", shown as "Fazioni"), both of which can be dropped on a ship sheet to fill Cargo & Passengers and Reputation
- **Ship ratings** that pick up modifiers from designs and fittings
- **Naval battles**: raider ship actors damaged on their ratings or on tracks for their parts (with resistances and weaknesses), attacks with armaments and rams from the ship sheet, and damage applied by the GM from the chat card, following the rulebook's "Battaglia Navale" options
- **Localization**: English, Ukrainian, and Italian. Italian translations of the compendiums are included and applied when the [Babele](https://foundryvtt.com/packages/babele) module is active

### Sheet rolls

The player, ship and hazard sheets have a local roll tray. Click an edge or
skill/language name to select it; selecting a skill suggests the first trained
edge, and Shift-click rolls that skill immediately with the selected or
suggested edge without consuming the tray.
Use the +1d6 buttons to select relevant aspects, ship items, bonuses or resources.
All selected sources and manual advantage share the two-die limit. Aspects
and bonuses with a full track, and used resources, are greyed out and cannot be
picked; only temporary tracks labelled Bonus can add a die (injuries, projects
and creations remain tracks, not dice sources). Selecting an aspect does not
mark its track (aspects are only marked by damage). Rolling with a bonus marks
one of its boxes, as the rulebook asks. Selecting a resource for advantage does not consume it: after
the roll, the chat card offers a button to mark it used (or give it back).
Resource loss or degradation after a disaster or damage, and the special
narrative uses of whispers, remain manually adjudicated. Ship rating labels
retain their existing dialog; their
+d6 button turns the sheet tray into a base track roll: one die per unmarked
box, with no edge, skill or advantage, and a conflict or disaster marks a box
of that track. Hazard presence buttons roll 1d6 plus the tray's cut.

The tray shows the pool before cut. Cuts are declared before the roll and
remove the highest results. A pool is at most six dice. If there is nothing to
roll (no dice, or a cut that would remove every die) the character rolls 1d6
and a triumph counts as a conflict.

The card of a sheet roll gives its owner (and the Firefly) actions after the
roll: add a cut and read the same dice again (the result and twist are
recomputed), mark resources used, and mark a box of an aspect, temporary
track, mire, ship rating or raider part, with a button to undo it. Cuts are
declared before the roll, so only the Firefly can lower a cut below the one
the roll was made with.

### Editing a character

Edit the name, image and background directly on the sheet. Click a rank or
track to mark it, right-click to clear it, and Shift- or Ctrl-click to burn or
unburn track boxes. Use the pencil buttons to edit aspects, temporary tracks,
resources, drives, mires and milestones; their context menus also offer editing
and deletion. Resources have their own character sheet tab. The item editor
includes the aspect track length and description, and the resource type, tags,
used state and details. Add entries with the plus
buttons or by dropping them from a compendium. Advancement costs and narrative
decisions are handled manually.

### Journal enrichers

You can embed these in any journal or rich-text field:

| Syntax                       | Result                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| `@Track[3,2]{Hull Breach}`   | An inline track with slot groups of 3 and 2, labelled "Hull Breach" (at most 12 groups of 30 boxes) |
| `@DisplayItem[<uuid>]{Name}` | A link to an item that displays it in chat                                                          |

### Ship combat module (optional)

For tactical ship combat with bridge stations, firing arcs and canvas overlays, install the companion module from this manifest URL (**Add-on Modules → Install Module**):

```
https://github.com/digennarot/wildsea-foundry/releases/latest/download/module.json
```

It requires [Causodes's Ship Combat (Core)](https://github.com/Causodes/causodes-shipcombat-core) and adds its ship, NPC ship, torpedo and component types, rolled with Wildsea dice pools. Its source is in [modules/wildsea-shipcombat](modules/wildsea-shipcombat); the core module's own texts are in English only.

## Development

The system loads straight from the repository, so there's no build step. Clone it into your Foundry `Data/systems/` folder as `wildsea`:

```sh
git clone https://github.com/digennarot/wildsea-foundry.git wildsea
```

Styles are written in LESS (`styles/*.less`) and Foundry loads the compiled `styles/wildsea.css`. Recompile it after changing a `.less` file:

```sh
npx less styles/wildsea.less styles/wildsea.css
```

The compiled file currently lists some rules in a different order than the sources (it differs by more than formatting), so check the sheets and the character generator by eye after recompiling.

The compendiums are stored twice: the JSON sources in `src/packs/<name>` and the LevelDB packs Foundry reads in `packs/<name>`. Edit the JSON, then compile each changed pack with Foundry's CLI:

```sh
npx @foundryvtt/foundryvtt-cli package pack -n backgrounds --in src/packs/backgrounds --out packs
```

The dice and naval rules have tests that run without Foundry (Node 22 or newer): `node --test test/`. These run on every push and pull request. The data model tests and the character-creation flow test load the field classes of a local Foundry install (`FOUNDRY_APP` = its `resources/app` folder, found automatically in the default Windows location) and are skipped without one. The CI machine has no Foundry, so its green result does not include them: run them locally before a release.

### Releasing

1. Bump `version` in `system.json` and add an entry to `CHANGELOG.md`.
2. Commit, then push a tag that matches the version with a `v` prefix:
   ```sh
   git tag v0.2.4
   git push origin v0.2.4
   ```
3. The [Release workflow](.github/workflows/release.yml) checks the version, zips the system, and publishes a GitHub release with `system.json` and the zip attached. It also attaches the ship combat module (`wildsea-shipcombat.zip` and its `module.json`); bump its own `version` in `modules/wildsea-shipcombat/module.json` when it changes.

## Credits

- Original system by Paul Cosgrove (demondownload)
- Foundry v13/v14 updates by Max Schreifels
- Attribute tooltips by Dan Stricoff (Mutex)

## License

The source code (JavaScript, Handlebars, LESS) is MIT licensed. Icons come from [Game-Icons.net](https://game-icons.net/) (CC-BY 3.0), and fonts come from Google Fonts (SIL OFL). _The Wildsea_ is © 2022 Felix Isaacs. This is an unofficial fan project and isn't affiliated with the publisher. See [LICENSE](LICENSE) for details.
