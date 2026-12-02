// Data models of every Wildsea actor and item type, each composed from the
// schema components (components.js). They replace template.json.
import { WILDSEA } from '../config.js'
import {
  details,
  hazardProfile,
  num,
  presence,
  ranks,
  ratingMods,
  ratings,
  slimList,
  text,
  track,
} from './components.js'

const { TypeDataModel } = foundry.abstract
const f = foundry.data.fields

const model = (schema) =>
  class extends TypeDataModel {
    static defineSchema() {
      return schema()
    }
  }

// lists a ship (and a raider, drawn on the ship sheet) keeps on itself
const shipLists = () => ({
  armaments: slimList(),
  cargoPassengers: slimList(),
  conditions: slimList(),
  outriders: slimList(),
  reputations: slimList({ trackMax: 3, burn: false }),
  rooms: slimList(),
})

export class PlayerModel extends model(() => ({
  bloodline: text(),
  origin: text(),
  post: text(),
  appearance: text(),
  edges: ranks(WILDSEA.edges, {}, WILDSEA.edgeMax),
  skills: ranks(WILDSEA.skills, {}, WILDSEA.skillMax),
  // every character speaks Low Sour
  languages: ranks(WILDSEA.languages, { lowSour: 3 }, WILDSEA.languageMax),
  drives: slimList(),
  mires: slimList({ trackMax: 2 }),
  milestones: slimList(),
})) {
  static migrateData(source) {
    // the skill was saved as "conconct" before v0.1
    const skills = source.skills
    if (skills && 'conconct' in skills) {
      skills.concoct ??= skills.conconct
      delete skills.conconct
    }
    return super.migrateData(source)
  }
}

export const ShipModel = model(() => ({
  ratings: ratings(1),
  stakes: new f.SchemaField({ value: num(), max: num() }),
  ...shipLists(),
}))

export const HazardModel = model(() => ({
  ...hazardProfile(),
  ...presence(),
}))

export const NpcModel = model(() => ({
  ...Object.fromEntries(
    [
      'bloodline',
      'profession',
      'faction',
      'kind',
      'appearance',
      'manner',
      'voice',
      'personality',
    ].map((k) => [k, text()]),
  ),
  description: new f.HTMLField({ required: true, blank: true }),
}))

export const RaiderModel = model(() => ({
  ...hazardProfile(),
  ...presence(),
  damageMode: new f.StringField({
    required: true,
    initial: 'equal',
    choices: Object.keys(WILDSEA.raiderDamageModes),
  }),
  ratings: ratings(3),
  ...shipLists(),
}))

// items: `type` is a free-text subtype (aspect kind, design slot, resource
// kind…), not the document type
const shipPart = (extra = {}) =>
  model(() => ({
    ...details(),
    ...ratingMods(),
    type: text(),
    stakes: num(1),
    track: track(0),
    ...extra,
  }))

export const AspectModel = model(() => ({
  ...details(),
  type: text(),
  track: track(5),
}))
export const TemporaryTrackModel = model(() => ({
  ...details(),
  type: text(),
  track: track(2),
}))
export const AttributeModel = model(() => ({
  ...details(),
  type: text(),
  track: track(0),
}))
export const ResourceModel = model(() => ({
  ...details(),
  type: text(),
  tags: text(),
  used: new f.BooleanField({ initial: false }),
}))
export const DesignModel = shipPart()
export const FittingModel = shipPart({
  damaged: new f.BooleanField({ initial: false }),
})
export const UndercrewModel = model(() => ({
  ...details(),
  ...ratingMods(),
  type: text(),
  stakes: num(1),
  track: track(8),
}))
export const ShipPartModel = model(() => ({
  ...details(),
  track: track(3),
  resistances: new f.ArrayField(text()),
  weaknesses: new f.ArrayField(text()),
  immunities: new f.ArrayField(text()),
}))

export const registerDataModels = () => {
  Object.assign(CONFIG.Actor.dataModels, {
    player: PlayerModel,
    ship: ShipModel,
    hazard: HazardModel,
    npc: NpcModel,
    raider: RaiderModel,
  })
  Object.assign(CONFIG.Item.dataModels, {
    aspect: AspectModel,
    attribute: AttributeModel,
    design: DesignModel,
    fitting: FittingModel,
    resource: ResourceModel,
    shipPart: ShipPartModel,
    temporaryTrack: TemporaryTrackModel,
    undercrew: UndercrewModel,
  })
}
