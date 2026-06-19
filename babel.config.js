module.exports = function (api) {
  const isTest = api.env("test");
  // Config depends on env (test vs build), so key the cache on NODE_ENV.
  api.cache.using(() => process.env.NODE_ENV);

  // three.js (>=0.160) ships static class blocks, which babel-preset-expo does
  // not transform by default. Required to bundle the 3D basketball game.
  const plugins = ["@babel/plugin-transform-class-static-block"];
  if (!isTest) {
    // Frame-processor + worklet runtimes. Left out under jest so the pure
    // logic modules (angles, repCounter) transpile without native runtimes.
    plugins.push("react-native-worklets-core/plugin");
    plugins.push("react-native-reanimated/plugin"); // must stay last
  }

  return {
    presets: ["babel-preset-expo"],
    plugins,
  };
};
