// A track in a journal or in the panel is typed text: without a limit one
// stray "@Track[100000000]" would ask the browser for millions of boxes
const MAX_GROUP = 30
const MAX_GROUPS = 12

// "3,2" or "3|2" as a list of box counts, each within the limits above
export const parseGroups = (groups = '') =>
  String(groups)
    .split(/[,\|]/)
    .slice(0, MAX_GROUPS)
    .map((group) => Math.min(MAX_GROUP, Math.max(0, parseInt(group) || 0)))

export default class WildseaTrack {
  constructor(data = {}) {
    this.id = data.id
    this.label = data.label
    this.value = data.value
    this.burn = data.burn
    this.visibility = data.visibility
    this.slotGroups = parseGroups(data.groups)
  }

  render() {
    const slots = []
    let index = 0
    for (const group of this.slotGroups) {
      if (group === 0) continue
      const groupSlots = []
      for (let i = 0; i < group; i++) {
        groupSlots.push(
          index < this.burn
            ? this.burnedSlot()
            : index < this.value
            ? this.markedSlot()
            : this.emptySlot(),
        )
        index += 1
      }
      slots.push(groupSlots.join(''))
    }
    return slots.join(this.breaker())
  }

  emptySlot() {
    return `<span class="slot"></span>`
  }

  markedSlot() {
    return `<span class="slot marked"></span>`
  }

  burnedSlot() {
    return `<span class="slot burned"></span>`
  }

  breaker() {
    return `<span class="break"></span>`
  }

  displayVisibility() {
    switch (this.visibility) {
      case 'hidden':
        return 'hidden-track'
      default:
        return this.visibility
    }
  }
}
