import { WILDSEA } from '../config.js'

const embeddedSource = (document) => {
  const source = document.toObject()
  delete source._id
  delete source.folder
  delete source.sort
  return source
}

const slimItem = (document, tracked = false) => ({
  id: foundry.utils.randomID(),
  text: document.name,
  ...(tracked ? { track: { value: 0, burn: 0, max: 2 } } : {}),
})

export class WildsailorComposer {
  static async create(draft, registry) {
    const errors = draft.validateDraft(registry)
    if (errors.length)
      throw new Error(`Cannot create Wildsailor: ${errors.join(', ')}`)

    const resolveItems = (uuids, collection) =>
      uuids.map((uuid) => {
        const document = collection.get(uuid.split('.').at(-1))
        if (!document) throw new Error(`Selected compendium item not found: ${uuid}`)
        return document
      })

    const aspects = resolveItems(draft.aspects, registry.aspects)
    const resources = resolveItems(draft.resources, registry.resources)
    const drives = resolveItems(draft.drives, registry.drives)
    const mires = resolveItems(draft.mires, registry.drives)
    const rankData = (values, keys) =>
      Object.fromEntries(keys.map((key) => [key, values[key] ?? 0]))
    const items = [...aspects, ...resources].map(embeddedSource)

    const actor = await Actor.create({
      name: draft.name.trim(),
      type: 'player',
      system: {
        bloodline: draft.bloodline,
        origin: draft.origin,
        post: draft.post,
        appearance: draft.appearance,
        edges: rankData(draft.edges, WILDSEA.edges),
        skills: rankData(draft.skills, WILDSEA.skills),
        languages: rankData(draft.languages, WILDSEA.languages),
        drives: drives.map((item) => slimItem(item)),
        mires: mires.map((item) => slimItem(item, true)),
      },
      items,
    })
    await actor.sheet.render(true)
    return actor
  }
}

