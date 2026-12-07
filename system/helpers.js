export const enrich = async (html, secrets = false) => {
  if (html)
    return await foundry.applications.ux.TextEditor.implementation.enrichHTML(html, {
      secrets: secrets,
      async: true,
    })

  return html
}

export const listToRows = (array, columns) => {
  const result = []
  let currentRow = []

  for (const index in array) {
    currentRow.push(array[index])

    if ((parseInt(index) + 1) % columns === 0) {
      result.push(currentRow)
      currentRow = []
    }
  }

  if (currentRow.length > 0)
    result.push(Array.from({ ...currentRow, length: columns }))

  return result
}

export const clamp = (value, max, min = 0) =>
  Math.min(max, Math.max(min, value))

export const bySort = (a, b) => a.sort - b.sort

// Moves entry `id` next to the entries it was dropped between. A sheet may
// show only part of a list (milestones split by subtype), so neighbours are
// used instead of the index in what is shown. Returns null when nothing moves.
export const moveNextTo = (list, id, { beforeId, afterId } = {}) => {
  const from = list.findIndex((i) => i.id === id)
  if (from < 0 || (!beforeId && !afterId)) return null
  const items = [...list]
  const [moved] = items.splice(from, 1)
  const to = beforeId
    ? items.findIndex((i) => i.id === beforeId)
    : items.findIndex((i) => i.id === afterId) + 1
  if (to < 0 || (!beforeId && to === 0)) return null
  items.splice(to, 0, moved)
  return items
}

export const isFull = (track) => track?.max > 0 && track.value >= track.max

// Marks (change > 0) or clears (change < 0) boxes of a track. Burning also
// marks the box; un-burning clears it unless marks remain above the burns.
export const markTrack = ({ value = 0, burn = 0, max = 0 }, change, isBurn) => {
  if (!isBurn) return { value: clamp(value + change, max, burn), burn }
  const newBurn = clamp(burn + change, max)
  return { value: value <= burn ? newBurn : Math.max(value, newBurn), burn: newBurn }
}

// Hazard and raider aspects ship without a track (damage tracks are optional
// for the Firefly); they are played, shown and rolled as 3-box tracks.
export const DEFAULT_ASPECT_TRACK_MAX = 3
export const withDefaultTrackMax = (track) =>
  track?.max > 0
    ? track
    : { value: 0, burn: 0, ...track, max: DEFAULT_ASPECT_TRACK_MAX }

export const clickModifiers = (event) => event.shiftKey || event.ctrlKey

export const renderTemplate = (path, data) =>
  foundry.applications.handlebars.renderTemplate(path, data)

// Anchors a non-popout panel after #ui-top and renders it whenever the canvas is ready.
// If #ui-top is not in the DOM yet, the anchor is retried right before the first render,
// so the panel never renders without its anchor and never leaves a duplicate id behind.
export const mountPanel = (id, getPanel) => {
  const insertAnchor = () => {
    const top = document.querySelector('#ui-top')
    if (!top) return false

    const template = document.createElement('template')
    template.setAttribute('id', id)
    top.insertAdjacentElement('afterend', template)
    return true
  }

  insertAnchor()

  Hooks.on('canvasReady', () => {
    if (!document.getElementById(id) && !insertAnchor())
      console.warn(`wildsea | #ui-top not found, cannot anchor panel ${id}`)
    getPanel().render(true)
  })
}
