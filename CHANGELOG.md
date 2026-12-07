# The Wildsea (Unofficial) - FoundryVTT

## Unreleased

- Fix: restore shared template loading so character sheets open and the character generator can finish
- Fix: the character generator closes once the character is created, so a sheet that fails to open can no longer lead to duplicate characters; a failed creation now shows an error
- Fix: tracks typed in journals or the panel are limited to 12 groups of 30 boxes, so a stray `@Track[100000000]` can no longer freeze the page
- Roll cards: after the roll, only the Firefly can lower a cut below the one the roll was declared with
- Faster character sheets (items are enriched together) and character generator (compendium tags are found once)
- Cleanup: removed the roll engine wrapper, a duplicate track refresh, unused config and an unused token image
- Tests now run on every push and pull request; new tests cover the forged-card checks of naval attacks and focus requests, the creation flow and the cut rule
- Documented the build steps for styles and compendiums, and the limits of secret tracks
- Fix: a ship rating rolled from its dialog (or for a naval attack) now marks a box on a conflict or disaster, like the sheet's quick roll
- Fix: applying naval damage no longer overwrites a box marked while its dialog was open
- Fix: a ship rating with no boxes is no longer marked as if it had six
- Fix: the dice pool window posts under the user's character, not the selected token
- Fix: a click on Create while the character generator closes no longer makes a second character
- Cleanup: one shared "track is full" check, the dice tray posts through the shared roll card, `game.i18n.format` replaced by `localize` (V14), unused dice pool methods removed

## v0.2.34

- Sheet rolls: temporary tracks labelled Bonus can be used for advantage and lose a box when rolled; full tracks, injuries, projects and creations are unavailable as dice sources, as are used resources
- Sheet roll cards: authors and actor owners can add or remove a cut after the roll (the result is read again), mark resources used, and mark or undo a box of an aspect, temporary track, mire, ship rating or raider part
- Fix: quick consecutive clicks on tracks no longer lose a mark

## v0.2.33

- Storyteller's Cinema: the falling leaves always animate, even when the system requests reduced motion

## v0.2.32

- Storyteller's Cinema: added an animated full-screen autumn-leaf overlay in cinematic mode

## v0.2.31

- Character sheets: moved temporary tracks to their own tab

## v0.2.30

- Character sheets: added tabs and visible edit buttons for aspects, temporary tracks, resources, drives, mires and milestones
- Resource sheets: added an editor for their details
- Character tabs: improved contrast and keyboard accessibility, and moved resources to their own tab

## v0.2.29

- Fix: the character generator offers additional compendium resources, drives, and mires when the selected backgrounds provide too few to finish creation
- Fix: narrative counters show the selections made, and English equipment options include gear
- Background cards and tooltips show their linked choices instead of repeated instructions; duplicate Foundry tooltips are suppressed

## v0.2.28

- Character generator: descriptions are now shown directly on background, aspect, resource, drive and mire cards
- Character and actor sheets: unified with the guided generator's dark, gold and grey palette

## v0.2.27

- Character generator: a search field filters the options of each step (accents ignored), and hovering or focusing an option shows its description in a tooltip
- Fix: hazard and raider aspects without a stored track are played, shown and rolled as three-box tracks, so they can be used in the roll pool
- Fix: the character generator's suggestions keep the draft's computed values (budget, edge spent) instead of losing them
- Styles for the character generator and the roll tray; new strings in English, Italian and Ukrainian
- Tests: pool and suggestion cases for the changes above

## v0.2.26

- Fix: a linked item (`@DisplayItem`) that links back to itself, directly or through another item, no longer freezes the page
- Fix: a double-click on Create in the character generator no longer makes two characters
- Fix: applying a naval attack card twice quickly no longer opens two dialogs
- Security: only the player who owns the attacker can make the GM apply an attack card; a card posted with other flags is refused
- Fix: a refused aspect or resource pick on the sheet no longer clears the base track roll
- Fix: the track panel saves its changes one after another, so two quick clicks cannot overwrite each other
- Fix: marking a track that another GM just deleted no longer errors
- Fix: the dice tray moves at most once per frame while the window is resized
- The roll card is built in one place (`postRollCard`), also exposed to the ship combat module as `game.wildsea.dice.postRollCard`
- Tests: the starting rank limits run without Foundry; the data model tests still need a local Foundry install (see the README)

- Rules audit against the rulebook (ch.2 "Le Regole", ch.6 "Elementi del Personaggio", ch.7 "Creazione del Personaggio"):
  - Fix: a pool with nothing to roll (no dice, or every die cut) rolls 1d6 and only a triumph counts as a conflict; a conflict no longer drops to a disaster
  - Fix: a pool is at most six dice (one edge, up to three ranks, up to two advantage), whichever roll builds it, including the Wildsea Ship Combat module
  - Fix: a ship base track roll is one die per unmarked box, with no edge, skill or advantage, and marks a box of the track on a conflict or a disaster
  - Fix: a Novice cannot start a language above rank 2 (the free Low Sour stays at 3), in the character generator, its suggestions and its validation
  - A player sheet warns when adding or dropping an aspect beyond seven; only the GM can go over the limit
  - New: on a player sheet, a mire button in the roll tray adds a cut equal to that mire's marked boxes, for actions against it (the table decides when it applies); a disaster with resources in the pool reminds that they may be damaged or lost
  - Fix: the character generator's suggestions (tags by post, bloodline and origin, and names by bloodline) now also match the English compendium names (Hacker, Slinger, Dredger, Ironbound, Mothryn…), not only the Italian ones

## v0.2.25

- Security: the labels of `@Track[...]{...}` and the names of `@DisplayItem[...]{...}` are shown as text, so HTML written in them can no longer run in another player's (or the GM's) browser
- Fix: a negative cut typed in the dice pool no longer cuts every die but the lowest; it counts as no cut
- The dice tray rolls through the same dice engine as the sheets: cut dice show as dropped in Dice So Nice!, and the roll's total is the die that counts instead of the sum of the dice
- Wildsea Ship Combat: a negative accuracy modifier now lowers the chance to hit in full hit resolution too (a natural 6 still hits), as it already did for single shots
- The release zip includes `macros/tiro-wildsea.js`, and the release workflow runs every test file
- Removed leftovers for Foundry versions before 14 (TinyMCE styles, the old global `renderTemplate`)

## v0.2.24

- Foundry VTT 14 only. `template.json` is gone: every actor and item type has a data model (`system/data/models.js`), composed from shared field components (tracks, slim lists, ratings, rating mods, hazard senses). Strings saved in old worlds (such as a blank track size or a rating mod of "2") are read as numbers, and the old "conconct" skill becomes Concoct
- On the first start, the GM's client re-saves every actor, item and unlocked world compendium in the new format. A document that cannot be saved is skipped and listed in the console
- All sheets, the dice pool, the tracks panel and the focus panel use Foundry's ApplicationV2: no more deprecation warnings for the old sheets. Clicks, right clicks and shift/ctrl burns on tracks work as before; descriptions open in the ProseMirror editor with a toggle
- The dice pool button is now a tool in the token controls
- New dice graphics. Every roll (dice pool, ship ratings, dice tray, Wildsea Ship Combat) posts the same chat card: dice drawn with pips, the die that counts first and larger, cut dice set apart, the doubles of a twist underlined, and the pool (edge, skill, advantage, cut) always visible. The dice tray shows pip dice, larger buttons and a mark for each cut die
- The title of the roll card is translated ("Tiro" in Italian) instead of always reading "Roll"
- New items (aspects, resources, ship parts…) get Foundry's default icon instead of none
- Milestones can be reordered by dragging within the major and minor columns: before, some drags snapped back
- Raider parts are always listed in the same order in the damage dialog

## v0.2.23

- The compendium folder in the sidebar follows the GM's language ("Selvapelago" in Italian, "The Wildsea" in English), unless it was renamed by hand
- Italian compendium names: the "Journals" compendium is now "Diari", and the last supplement folders of the Character Aspects are translated (Mano Destra Rossa, Forbici a un Braccio, Il Richiamo della Sirena)

## v0.2.22

- Wildsea Ship Combat 0.1.1: the world no longer stops loading with the module enabled ("The ShipModel subclass of DataModel must define its Document schema"), and the combat ship sheets open (the `add` and `config` helpers their templates need were missing). Raiders get a role (hunter, raider, hauler, warship, scout)

## v0.2.21

- Naval battles, as the rulebook's "Battaglia Navale" section describes them (ch.10, "Navi Predoniche"):
  - New actor type **Raider Ship** ("Nave Predonica"): an active hazard with the six ratings of a ship (rollable, with an editable number of boxes), armaments and bite, drives, aspects, quirks and resources. Its damage goes either on its ratings ("On Equal Footing": total impact counts as normal impact and marks 1 box, anything weaker is ignored) or on tracks for the parts of its ship and crew ("Part Crew, Part Ship", new item type **Raider Part** with resistances, weaknesses and immunities by damage type; anything weaker than a ship armament loses one step of impact). The sheet shows the total boxes and when the raider is neutralised
  - On the ship sheet, a crosshair beside the ratings, every armament (fittings of an armament type, or that deal massive damage) and every bite that deals damage opens a naval attack: pick the target (targeted tokens first), the weapon, the damage type and impact (read from the weapon's text by default, in English and Italian) and optionally roll a rating, such as Saws to ram. The chat card lets the GM apply the damage: a dialog lists the target's tracks with the boxes each would take, and allows a manual number or burning instead of marking. Applying the same card again asks for confirmation first
  - Ramming with a bite that does not spare the hull (unlike the Ramming Prow) warns that your own ship is damaged too, with a GM button to mark it
  - On the raider sheet, the crosshairs damage the crew's ship: pick the rating and the boxes (light 1-2, medium 3-4, heavy 5-6), or burn them
- Optional **Wildsea Ship Combat** module (`modules/wildsea-shipcombat`, released as its own `module.json`): a companion for [Causodes's Ship Combat](https://github.com/Causodes/causodes-shipcombat-core) that brings its bridge stations, canvas overlays and tactical combat to the Wildsea, rolled with Wildsea dice pools (skill + edge, advantage and cut; disaster, conflict and triumph become success levels)
- `game.wildsea.dice` exposes `rollPool` and `readPool` to modules and macros

## v0.2.20

- Worlds without an active scene no longer show a black screen in cinematic mode: once per world, the GM's client creates the "Selvapelago" scene ("The Wildsea" in English) with the Foxloft illustration as its map and cinematic background, and activates it. It is skipped when the "Default Cinematic Background" setting is off, and after that first time the GM is free to deactivate or delete it

## v0.2.19

- libWrapper and socketlib, needed by Storyteller's Cinema, are now required by the system, so Foundry installs them with it
- The GM's client checks at every startup that Storyteller's Cinema, libWrapper and socketlib are enabled, and turns on whichever is off (reloading the world once). Before, only the module itself was enabled: its wrappers and sockets failed, and clearing subtitles threw "socket.executeForEveryone is not a function"

## v0.2.18

- Storyteller's Cinema settings (view mode, cinematic background and its dimness) are back in the first tab of the scene configuration: on Foundry 13/14 the module put them in the last tab
- Scenes without a cinematic background (imported, duplicated or created after the first setup) no longer open cinematic mode on black: the GM gives them the Foxloft illustration when viewing them, unless the "Default Cinematic Background" setting is off. A background cleared on purpose stays empty
- Fix an error thrown at startup on Foundry 14 (TinyMCE no longer exists)

## v0.2.17

- The dice tray is now a floating panel and no longer covers the chat messages that appear above the chat input. Drag it by its "Dice Tray" bar; each player's position is remembered, and a double-click on the bar puts it back in its default spot
- Default spot: beside the chat input, left of the controls next to it (such as the cinematic mode's toggles), moved above the hotbar when they would overlap and left of the sidebar when the chat input is inside it. An unmoved tray follows the chat input when the sidebar or the cinematic mode moves it

## v0.2.16

- Dice tray above the chat input: pick the pool (1 to 6 dice, right-click a die to roll it straight away), the cut (0 to 5), the roll type from the rulebook tables (action, attack, defense, resources, rest, crafting, ship rating) and "no pool" (1d6, a triumph counts as a conflict). The chat card strikes through the cut dice, colours the deciding die and the outcome (green triumph, yellow conflict, red disaster) with the matching rulebook text, and shows a twist banner on doubles. The roll is attached to the message, so Dice So Nice! animates it and the chat message mode applies. The tray follows the chat input into the sidebar, the popout and the notifications area
- `game.wildsea.rollTray({ dice, cut, context, noPool })` runs the same roll from a macro; `macros/tiro-wildsea.js` is a ready-made dialog for it
- Fix: a sheet roll whose cut removed every die no longer fails; it rolls 1d6 and counts a triumph as a conflict

## v0.2.15

- The system now requires the Storyteller's Cinema module. When the active GM opens a world, the system enables it (with libWrapper and socketlib) and reloads the world once if it is installed but disabled. It explains what to do instead when the module or a dependency is missing or cannot be loaded, or when the GM cannot change the settings, and it never reloads twice in a row
- Storyteller's Cinema defaults, applied once per world after the system migrations: the "The Wildsea - Verdant Hull" skin is installed and activated, and the two "Bioluminescent Canopy" skins are installed too (the textured one with its textures shipped with the system). If the skins cannot be installed, the system tries again at the next load
- Scenes without a cinematic background get the Foxloft illustration (`st-cinema/wildsea-foxloft.webp`), and so do new scenes, except those imported from a compendium or duplicated. The new "Default Cinematic Background" world setting turns this off

## v0.2.14

- Compendium icons: replace the 119 icons that no longer exist in Foundry 13/14 (anvil, compass, potion) and the generic bag on character aspects, ship aspects, resources, cargo and hazard resources with matching Foundry core icons, chosen from each entry's name (weapons, tools, creatures, materials...) or, failing that, from its category. Hazards get an icon for their creature or phenomenon, temporary tracks one for their kind, bloodlines and posts one for their theme, and NPCs and passengers one for their bloodline

## v0.2.13

- Add an NPC actor type ("PNG" in Italian) with its own sheet, following the rulebook's recipe for NPCs: bloodline, profession, faction, type (Accessory or Integrated), distinctive traits (appearance, presence, voice), personality, drives, aspects and temporary tracks, resources and notes
- NPC sheet: the dice button next to Profile generates a name from the common name elements of the appendix, in Low Sour, Cthonic, Saprekk, Gaudimm or Knock. Dropping a bloodline or a post fills in Bloodline or Profession, dropping a faction fills in Faction, and dropping a drive adds it to Drives
- Add an "NPCs" compendium in Italian ("PNG" with Babele): the 36 quick NPCs of the chapter 11 regions, grouped by region and faction, with short summaries

## v0.2.12

- Release workflow: use actions/checkout v7 (Node 24) and pin the runner to Ubuntu 24.04

## v0.2.11

- Add a Focus panel at the top of the screen showing which character holds the narrative focus. The GM can give the focus to any player character or clear it; players can hijack it with a character they own. A hijack is whispered to the GM as a request, applied by the active GM after checking ownership and announced in chat; the player is told privately if it was not applied. Hijack buttons only appear while a GM is connected. The holder is cleared when its character is deleted
- The Tracks panel and the Focus panel now share the same mounting code

## v0.2.10

- Add a "Bloodlines, Origins & Posts" compendium ("Stirpi, Origini e Ruoli" with Babele): one entry for each of the 19 bloodlines, 11 origins and 33 posts, listing its traits, gear and companions as links to the Character Aspects compendium
- Add a "Drives, Mires & Milestones" compendium in Italian ("Motivazioni, Fardelli e Avanzamenti" with Babele): the suggested drives and mires from the quick creation of each bloodline, origin and post, plus the rulebook examples of drives, mires and major/minor milestones. Each bloodline, origin and post entry links its suggested drives and mires
- Add a "Temporary Tracks" compendium in Italian ("Tracciati Temporanei" with Babele): the rulebook example bonuses and injuries, the six advancement projects with their track lengths, and 2-box templates for cooked meals, potions and temporary gear. Drag them onto a character sheet to add them to its Temporary Tracks
- Add a "Resources" compendium in Italian ("Risorse" with Babele): the rulebook examples of salvage, specimens, charts and whispers, and the resources suggested by the quick creation of each bloodline, origin and post (linked from their entries). Drag them onto a character sheet to add them to its Resources
- Add a "Passengers" compendium in Italian ("Passeggeri" with Babele): the passengers from the six regions of chapter 11, with short summaries
- Ship sheet: dropping a passenger adds it to Cargo & Passengers
- Character sheet: dropping a bloodline, origin or post on it fills in that Background field instead of creating an item; dropping a drive, mire or milestone adds it to that list (mires with their 2-box track)

## v0.2.9

- Add a "Cargo" compendium in Italian ("Carichi" with Babele): the cargo examples from the rulebook and the cargo left by hazards, as resources tagged "Carico". Descriptions are summaries
- Add a "Factions" compendium in Italian ("Fazioni" with Babele): the twelve factions of the rulebook regions as journal entries, grouped by region, with home territory, goals and a summary
- Ship sheet: dropping a faction entry on it adds a Reputation track for that faction
- Character Aspects compendium: apply the rulebook v1.3 errata. Track lengths: Shard-Cloak 3, Ulcerous Alembic 3, Ridgeback Thick Skin 3, Mechanical Grinder 4, Lightning's Call 4. The Crash aspect Thick Skin is renamed I've Had Worse. Toolbelt now says it consumes salvage, and Multitasker and Ceaseless Tending say you roll once (Italian translations updated too). 19 more track lengths aligned with the Italian rulebook: All So Familiar 3, Arachnid Mobility 3, Archaeodermis 2, Calico Slink 4, Chipping Tools 3, Cramped Conditioning 3, Crushing Blows 4, Docker Threads 4, Drone Attendant 3, Elaborate Beard-Braids 4, Fragments Like Gods 3, Intricate Tattoos 5, Running Quiet 2, Seared Skin 4, Silkwire Coil 5, Sturdy Instrument 4, Tar-Scrawl Tattoos 4, Voltomotive Interfacing 3, Whirl-Crafted Rabir 4
- Ship sheet: dropping a resource on it adds it to Cargo & Passengers (with its tags, except "Carico") instead of creating an item the sheet cannot show

## v0.2.8

- Ship Aspects compendium: group the 58 flat folders into Design, Fittings (Motif, Additions, Rooms, Armaments, Outriders, Airborne, Delving, Gardens, Quiet) and Undercrew (Gangs, Beast Packs, Insect Packs, Officers, each split into Base/Delving/Gardening/Rising), with Italian folder names through Babele
- Character Aspects compendium: folders ordered Bloodline, Origin, Post, Extra; supplement folders moved under Extra and non-standard bloodlines under Bloodline; each bloodline, origin and post split into Traits, Gear and Companions
- Hazards compendium: each category split into Complex and Basic hazards (Complessi/Base); the compendium label is now "Hazards", translated to "Pericoli" through Babele
- Group the system's compendiums in a "The Wildsea" folder in the Compendium sidebar
- Rebuild all compendium packs so they include their LevelDB manifest again, and keep their JSON sources in `src/packs`

## v0.2.7

- Add a "Pericoli" (Hazards) compendium in Italian with the hazards from chapter 10 of the rulebook: 56 complex hazards (with drives, presence, resources, aspects and quirks) and 89 basic hazards, organised by category. Names follow the official Italian rulebook; descriptions are summaries, so keep the book at hand for the full text
- Hazard sheet: add the Leviathan size, a blank size option and the Touch sense to Presence

## v0.2.6

- Use the official Italian names for three translated aspects (Sentinella, Birra d'Acero, Farfalle Coda di Drago Verde)

## v0.2.5

- Add Italian translations of the compendiums (character aspects, ship aspects and the Quick Reference journal), applied through the Babele module

## v0.2.4

- Add Italian translation, using the terminology of the official Italian rulebook

## v0.2.2

- Updated to foundry V14. Removed some erroring code related to chat message posting for rolls.

## v0.2.1

- Fix expanding dice tooltips

## v0.2.0

- Basic FoundryVTT v13 compatibility

## v0.1.3

- Fix Hazard Attribute type on creation

## v0.1.2

- Add enricher for adding placeholder Tracks to journal entries

## v0.1.1

- Add Quick Reference rules Journal
- Attribute tooltips (Mutex)
- Fix access to Depth setting (#37)
- Fix display of ship aspect stake values

## v0.1.0

- FoundryVTT v12 support

## v0.0.14

- Add setting to change UI Track position

## v0.0.13

- Apply ratingMods for non-design ship items

## v0.0.12

- Fix errors in compendium pack entries

## v0.0.11

- Add compendium packs to the CI

## v0.0.10

- Add compendium packs of character and ship aspects

## v0.0.9

- Leaf bullet icon
- Sortable slim items
- Improve UI Track dialog
- Add basic FoundryVTT v12 support
- Use Prosemirror editor for rich text fields
- Minimum Stake cost for ship items is now 0

## v0.0.8

- Allow UI Tracks to be "Open", "Hidden" or "Secret"
- Add drag-drop reordering for UI Tracks

## v0.0.7

- Add UI Tracks

## v0.0.6

- Fix dice roll outcomes

## v0.0.5

- Add ship rating rolls
- Update Ship rating modifiers
- Fix burn in chat messages
- Add outcome tooltips to chat messages
- Add option to disable Burn tooltip message

## v0.0.4

- Resolves shift click issue with burn in Firefox

## v0.0.3

- Add Burn for tracks
- Add missing translation
- Ship rating styling

## v0.0.2

- Adds dice rolling

## v0.0.1

- First usable version of the player character sheet
