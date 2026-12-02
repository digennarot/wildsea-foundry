const { JournalEntrySheet } = foundry.applications.sheets.journal

// The core journal sheet, opened large enough for the rulebook pages
export default class WildseaJournalSheet extends JournalEntrySheet {
  static DEFAULT_OPTIONS = { position: { width: 1100, height: 850 } }
}
