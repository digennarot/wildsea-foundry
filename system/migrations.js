// World migrations, run once by the GM in order of version
export const runMigrations = async () => {
  if (!game.users.activeGM?.isSelf) return

  const current = game.settings.get('wildsea', 'systemMigrationVersion')
  for (const [version, step] of STEPS) {
    if (current && !foundry.utils.isNewerVersion(version, current)) continue
    await step()
    await game.settings.set('wildsea', 'systemMigrationVersion', version)
  }
}

export const normalizeTrackVisibility = (tracks) => {
  for (const [id, track] of Object.entries(tracks)) {
    track.visibility = track.firefly ? 'secret' : 'open'
    tracks[id] = track
  }
  return tracks
}

async function migrateTrackVisibility() {
  const tracks = normalizeTrackVisibility(
    game.settings.get('wildsea', 'activeTracks'),
  )
  await game.settings.set('wildsea', 'activeTracks', tracks)
}

// The data models clean every document on load (template.json → V14
// TypeDataModel): this writes the cleaned `system` back, so the database
// holds numbers where it held strings and no keys the schema dropped.
const systemUpdate = (doc) => ({ _id: doc.id, system: doc.toObject().system })
const FULL = { diff: false, recursive: false, render: false }

const migrateItem = (item) => item.update(systemUpdate(item), FULL)

async function migrateActor(actor) {
  await actor.update(systemUpdate(actor), FULL)
  if (actor.items.size)
    await actor.updateEmbeddedDocuments(
      'Item',
      actor.items.map(systemUpdate),
      FULL,
    )
}

/**
 * Re-saves the system data of every world actor, item, embedded item and
 * unlocked world compendium. A failing document is logged and skipped so it
 * cannot stop the rest of the world from migrating.
 * shortcut: unlinked token deltas are not re-saved; they are cleaned on load anyway.
 */
export async function migrateWorld() {
  ui.notifications.info(game.i18n.localize('wildsea.migrationStart'))
  const failed = []
  const attempt = async (doc, fn) => {
    try {
      await fn(doc)
    } catch (err) {
      failed.push(doc.uuid)
      console.error(`wildsea | migration failed for ${doc.uuid}`, err)
    }
  }

  for (const actor of game.actors) await attempt(actor, migrateActor)
  for (const item of game.items) await attempt(item, migrateItem)

  for (const pack of game.packs) {
    if (pack.locked || pack.metadata.packageType !== 'world') continue
    const fn = { Actor: migrateActor, Item: migrateItem }[pack.documentName]
    if (!fn) continue
    for (const doc of await pack.getDocuments()) await attempt(doc, fn)
  }

  if (failed.length)
    ui.notifications.warn(
      game.i18n.localize('wildsea.migrationFailed', { count: failed.length }),
      { permanent: true },
    )
  else ui.notifications.info(game.i18n.localize('wildsea.migrationDone'))
}

const STEPS = [
  ['0.0.8', migrateTrackVisibility],
  ['0.2.24', migrateWorld],
]
