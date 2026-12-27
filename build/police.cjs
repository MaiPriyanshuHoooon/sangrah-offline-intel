// Installer settings for the police edition: the army ones with its own app id, name and file name.
const { build } = require('../package.json')
const name = 'SANGRAH Police Edition'
module.exports = {
  ...build, appId: 'in.sangrah.police', productName: name,
  extraMetadata: { name: 'sangrah-police', productName: name, description: 'Offline input register for police units' },
  win: { ...build.win, artifactName: 'SANGRAH-Police-Setup-${version}.exe' },
  nsis: { ...build.nsis, shortcutName: name }
}
