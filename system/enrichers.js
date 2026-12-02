import { enrich } from './helpers.js'
import WildseaTrack from './applications/tracks/track.js'

export const setupEnrichers = () => {
  CONFIG.TextEditor.enrichers = CONFIG.TextEditor.enrichers.concat([
    {
      // DisplayItem - uuid, name
      pattern: /@DisplayItem\[(.+?)\](?:{(.+?)})?/gm,
      enricher: async (match) => await enrichItem(match),
    },
    {
      //Track - groups, label
      pattern: /@Track\[(.+?)\](?:{(.+?)})?/gm,
      enricher: async (match) => await enrichTrack(match),
    },
  ])
}

const enrichTrack = async (match) => {
  const [_m, groups, label] = match
  const trackLabel = label ?? game.i18n.localize('wildsea.track')
  const track = new WildseaTrack({ label: trackLabel, groups })
  const container = document.createElement('span')
  container.className = 'track'
  foundry.utils.mergeObject(container.dataset, { label: trackLabel, groups })

  if (game.user.isGM) {
    const tooltip = game.i18n.localize('wildsea.track_tooltip')
    foundry.utils.mergeObject(container.dataset, { tooltip })
  }

  // the label comes from text anyone may write (&lt; arrives here as <)
  container.innerHTML = `<a class="label">${Handlebars.escapeExpression(trackLabel)}</a> <span class="slots">${track.render()}</span>`
  return container
}

// Items whose text is being expanded. A link back to one of them (A links to
// B, B links to A) shows only the link, instead of expanding forever.
const expanding = new Set()

const enrichItem = async (match) => {
  const [_m, uuid, name] = match
  const item = await fromUuid(uuid)
  // uuid and name come from text anyone may write (&lt; arrives here as <)
  const escape = Handlebars.escapeExpression
  const itemName = escape(name ?? item?.name ?? uuid)

  const container = document.createElement('div')
  container.className = 'wildsea-item'
  let html = `@UUID[${escape(uuid)}]{${itemName}}`

  const expand = item && !expanding.has(item.uuid)
  if (expand) {
    const traits = []
    if (item.system.stakes) traits.push(stakesText(item.system.stakes))
    if (item.system.track && item.system.track.max > 0)
      traits.push(trackText(item.system.track))
    if (item.system.type) {
      if (!['design', 'fitting'].includes(item.type))
        traits.push(escape(item.system.type))
    }

    html = `<h3><a class="content-link" data-link draggable="true" data-uuid="${escape(item.uuid)}" data-id="${escape(item.id)}">${itemName}</a>`
    if (traits.length > 0) html += ` <small>${traits.join(' ')}</small>`
    html += '</h3>'
    if (item.system.details) html += item.system.details
    if ((item.system.ratingMods?.length || 0) > 0) {
      html += '<ul>'
      html += item.system.ratingMods
        .map((mod) => {
          const sign = mod.value >= 0 ? '+' : ''
          return `<li><strong>${game.i18n.localize(
            `wildsea.${mod.rating}`,
          )} ${sign}${mod.value}</strong></li>`
        })
        .join('')
      html += '</ul>'
    }
  }

  if (expand) expanding.add(item.uuid)
  try {
    container.innerHTML = await enrich(html)
  } finally {
    if (expand) expanding.delete(item.uuid)
  }
  return container
}

const trackText = (track) => {
  return `${track.max}-Track`
}

export const stakesText = (s) => {
  const stakes = parseInt(s)
  if (stakes === 0) return game.i18n.localize('wildsea.free')
  if (stakes === 1) return game.i18n.localize('wildsea.stakesOne')
  return game.i18n.localize('wildsea.stakesMany', { stakes })
}
