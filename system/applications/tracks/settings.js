export const registerWildseaTrackSettings = () => {
  // shortcut: a world setting reaches every client, so secret tracks are only
  // hidden by the templates (a player can read them from the console); move
  // them to GM-only storage if a table needs them truly secret.
  game.settings.register('wildsea', 'activeTracks', {
    name: 'Active Tracks',
    scope: 'world',
    type: Object,
    default: {},
    config: false,
    onChange: () => game.wildsea.trackDatabase.refresh(),
  })

  game.settings.register('wildsea', 'trackPosition', {
    config: true,
    scope: 'world',
    name: 'SETTINGS.trackPosition.label',
    hint: 'SETTINGS.trackPosition.hint',
    type: String,
    choices: {
      bottom: 'SETTINGS.trackPosition.bottom',
      top: 'SETTINGS.trackPosition.top',
    },
    default: 'top',
    requiresReload: true,
  })
}
