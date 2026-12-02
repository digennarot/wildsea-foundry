import { WILDSEA } from '../config.js'

export const CREATION_CATALOG = Object.freeze({
  modes: Object.freeze({
    novice: Object.freeze({
      edges: 3,
      ranks: 8,
      rankMax: 2,
      aspects: 4,
      resources: 4,
    }),
    veteran: Object.freeze({
      edges: 3,
      ranks: 15,
      rankMax: 3,
      aspects: 6,
      resources: 6,
    }),
  }),
  skillTags: Object.freeze({
    brace: ['resilience', 'physical'],
    break: ['combat', 'physical'],
    concoct: ['alchemy', 'craft'],
    cook: ['craft', 'nature'],
    delve: ['exploration', 'ruins'],
    flourish: ['nature', 'growth'],
    hack: ['combat', 'weapons'],
    harvest: ['nature', 'resources'],
    hunt: ['combat', 'nature'],
    outwit: ['social', 'deception'],
    rattle: ['social', 'intimidation'],
    scavenge: ['craft', 'resources'],
    sense: ['awareness', 'nature'],
    study: ['knowledge', 'ruins'],
    sway: ['social', 'leadership'],
    tend: ['healing', 'nature'],
    vault: ['agility', 'exploration'],
    wavewalk: ['sea', 'travel'],
  }),
  edgeTags: Object.freeze({
    grace: ['agility', 'finesse', 'stealth'],
    iron: ['physical', 'resilience', 'strength'],
    instinct: ['awareness', 'nature', 'survival'],
    sharps: ['knowledge', 'planning', 'precision'],
    teeth: ['combat', 'passion', 'weapons'],
    tides: ['sea', 'spirituality', 'travel'],
    veils: ['deception', 'spirituality', 'stealth'],
  }),
  postTags: Object.freeze({
    alchimista: ['alchemy', 'craft'],
    alchemist: ['alchemy', 'craft'],
    apripista: ['combat', 'exploration', 'nature'],
    wayfinder: ['combat', 'exploration', 'nature'],
    artigliere: ['combat', 'weapons', 'precision'],
    gunner: ['combat', 'weapons', 'precision'],
    cacciatore: ['combat', 'nature', 'survival'],
    hunter: ['combat', 'nature', 'survival'],
    chirurgo: ['healing', 'knowledge'],
    surgeon: ['healing', 'knowledge'],
    cuoco: ['craft', 'nature'],
    cook: ['craft', 'nature'],
    draghista: ['exploration', 'resources', 'stealth'],
    salvager: ['exploration', 'resources', 'stealth'],
    fattorino: ['travel', 'social'],
    courier: ['travel', 'social'],
    filibustiere: ['combat', 'weapons'],
    corsair: ['combat', 'weapons'],
    magnetista: ['craft', 'resources'],
    magnetist: ['craft', 'resources'],
    mescitore: ['nature', 'spirituality'],
    mixologist: ['nature', 'spirituality'],
    mesmerista: ['knowledge', 'spirituality'],
    mesmerist: ['knowledge', 'spirituality'],
    navigatore: ['knowledge', 'sea', 'travel'],
    navigator: ['knowledge', 'sea', 'travel'],
    pioniere: ['exploration', 'social', 'travel'],
    pioneer: ['exploration', 'social', 'travel'],
    smanettone: ['craft', 'resources'],
    tinkerer: ['craft', 'resources'],
    smantellatore: ['combat', 'physical', 'strength'],
    breaker: ['combat', 'physical', 'strength'],
    tempesta: ['combat', 'sea', 'spirituality'],
    stormcaller: ['combat', 'sea', 'spirituality'],
    // names as the English compendium spells them (src/packs/backgrounds)
    hacker: ['combat', 'exploration', 'nature'],
    slinger: ['combat', 'weapons', 'precision'],
    char: ['craft', 'nature'],
    dredger: ['exploration', 'resources', 'stealth'],
    wordbearer: ['travel', 'social'],
    screw: ['craft', 'resources'],
    steep: ['nature', 'spirituality'],
    mesmer: ['knowledge', 'spirituality'],
    horizoneer: ['exploration', 'social', 'travel'],
    rattlehand: ['craft', 'resources'],
    crash: ['combat', 'physical', 'strength'],
    tempest: ['combat', 'sea', 'spirituality'],
  }),
  backgroundTags: Object.freeze({
    ardente: ['resilience', 'spirituality'],
    corazzata: ['strength', 'spirituality', 'sea'],
    ektus: ['strength', 'nature', 'resilience'],
    falenide: ['agility', 'social', 'creativity'],
    gau: ['nature', 'growth', 'stealth'],
    ketra: ['stealth', 'craft', 'knowledge'],
    tzelicrae: ['stealth', 'agility', 'deception'],
    ambrati: ['knowledge', 'spirituality'],
    ancorati: ['spirituality', 'sea'],
    eradicati: ['sea', 'survival', 'travel'],
    esposti: ['resilience', 'strength', 'survival'],
    gentedellestrisce: ['social', 'trade', 'travel'],
    svettanti: ['agility', 'exploration'],
    // names as the English compendium spells them
    ardent: ['resilience', 'spirituality'],
    ironbound: ['strength', 'spirituality', 'sea'],
    mothryn: ['agility', 'social', 'creativity'],
    amberclad: ['knowledge', 'spirituality'],
    anchored: ['spirituality', 'sea'],
    rootless: ['sea', 'survival', 'travel'],
    ridgeback: ['resilience', 'strength', 'survival'],
    spitborn: ['social', 'trade', 'travel'],
    shankling: ['agility', 'exploration'],
  }),
  languageTags: Object.freeze({
    cthonic: ['knowledge', 'ruins'],
    saprekk: ['nature', 'strength'],
    gaudimm: ['nature', 'growth'],
    knock: ['stealth', 'social'],
    brasstongue: ['craft', 'resources'],
    rakaspit: ['combat', 'passion'],
    lyrebite: ['spirituality', 'social'],
    oldhand: ['knowledge', 'ruins'],
    signalling: ['social', 'travel'],
    highvin: ['travel', 'agility'],
  }),
})

export const normalizeTag = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

// Highest rank a section can start at: edges stay at one, skills and
// languages at the mode's limit (2 for a Novice, 3 for a Wolf of the Wildsea);
// Low Sour is the free language, always at 3.
export const startingRankMax = (budget, section, key) => {
  if (section === 'edges') return WILDSEA.edgeMax
  if (section === 'languages' && key === 'lowSour') return WILDSEA.languageMax
  return budget.rankMax
}

