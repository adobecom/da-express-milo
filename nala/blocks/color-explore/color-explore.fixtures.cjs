// Fixed IDs keep the data service's derived popularity in snapshot order.
// The extra palette keeps "Load more" visible after the initial 24 cards.
const themes = [
  { id: 'nala-palette-0-160', name: 'color theme_Screenshot 2026-05-04 at 10' },
  { id: 'nala-palette-1-136', name: 'color theme_Screenshot 2026-07-09 alle 11' },
  { id: 'nala-palette-2-393', name: 'sentinela triade' },
  { id: 'nala-palette-3-344', name: 'color theme_Sabrina_07' },
  { id: 'nala-palette-4-145', name: 'Dining room of a canteen or cafeteria' },
  { id: 'nala-palette-5-73', name: 'TEK RENK' },
  { id: 'nala-palette-6-102', name: 'color theme_Sabrina_Shooting Benicarlo' },
  { id: 'nala-palette-7-38', name: 'My Color Theme' },
  { id: 'nala-palette-8-22', name: 'My Color Theme' },
  { id: 'nala-palette-9-186', name: 'palette' },
  { id: 'nala-palette-10-79', name: 'Home blue' },
  { id: 'nala-palette-11-283', name: 'My Color Theme' },
  { id: 'nala-palette-12-20', name: 'My Color Theme' },
  { id: 'nala-palette-13-220', name: 'My Color Theme' },
  { id: 'nala-palette-14-45', name: 'sentinela Mono' },
  { id: 'nala-palette-15-140', name: 'sentinela quad' },
  { id: 'nala-palette-16-23', name: 'My Color Theme' },
  { id: 'nala-palette-17-11', name: 'My Color Theme' },
  { id: 'nala-palette-18-57', name: 'TerTerreNuances' },
  { id: 'nala-palette-19-46', name: 'sentinela analogo' },
  { id: 'nala-palette-20-38', name: 'Home blue warm' },
  { id: 'nala-palette-21-2', name: 'palette' },
  { id: 'nala-palette-22-140', name: 'TenThingsIHateAboutYou' },
  { id: 'nala-palette-23-54', name: 'TEK RENKK' },
  { id: 'nala-palette-24-86', name: 'Nala additional palette' },
].map((theme) => ({
  ...theme,
  createdAt: '2026-10-01T00:00:00Z',
  swatches: ['264653', '2A9D8F', 'E9C46A', 'F4A261', 'E76F51'].map((hex) => ({ hex })),
}));

module.exports = { themes };
