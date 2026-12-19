// Static hosts omit hidden .pnpm directories. Give exported dependency
// assets a public path before Metro emits both the file and its bundle URL.
module.exports = (asset) => {
  const location = asset.httpServerLocation;
  if (!location.includes("?export_path=") || !location.includes("/.pnpm/")) return asset;
  return {
    ...asset,
    httpServerLocation: location.replace(/(\?export_path=\/?assets\/)\.\.\/.*\/node_modules\//, "$1vendor/"),
  };
};
