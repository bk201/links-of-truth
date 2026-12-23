// The core files are classic scripts that share one global namespace.
require('../src/core/domains.js');
require('../src/core/pages.js');
require('../src/core/matcher.js');
require('../src/core/rules.js');
module.exports = globalThis.LinksOfTruth;
