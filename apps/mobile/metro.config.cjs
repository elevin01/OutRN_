const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
config.transformer.assetPlugins.push(require.resolve("./scripts/public-asset-path.cjs"));
module.exports = config;
