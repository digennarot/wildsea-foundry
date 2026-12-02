import { renderTemplate } from './helpers.js'

// Shows a form dialog; `handler` receives its <form> element and returns the
// result, and closing or cancelling resolves to { cancelled: true }.
export const renderDialog = async (
  title,
  handler = (_form) => ({}),
  data = {},
  template = 'systems/wildsea/templates/dialogs/simple.hbs',
) => {
  const content = await renderTemplate(template, data)

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title },
    classes: ['wildsea-dialog'],
    content,
    buttons: [
      {
        action: 'yes',
        icon: 'fas fa-check',
        label: 'wildsea.submit',
        default: true,
        callback: (_event, button) => handler(button.form),
      },
      {
        action: 'cancel',
        icon: 'fas fa-times',
        label: 'wildsea.cancel',
      },
    ],
    rejectClose: false,
  })

  return result && result !== 'cancel' ? result : { cancelled: true }
}
