/**
 * Metro configuration for React Native
 * https://github.com/facebook/react-native
 *
 * @format
 */

const path = require('path');

const root = __dirname;
const sdkRoot = path.resolve(root, 'libs/react-native-voip-sdk');

// Normalize to forward slashes — avoids invalid RegExp on Windows (backslash in char classes)
const blockSdkNodeModules = path
  .join(sdkRoot, 'node_modules')
  .replace(/\\/g, '/')
  .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  // Watch SDK source so Metro picks up changes during dev
  watchFolders: [sdkRoot],

  resolver: {
    // Force Metro to resolve ALL modules from root node_modules.
    // This prevents the duplicate-React problem when using file: linked packages.
    extraNodeModules: new Proxy(
      {},
      {
        get: (_, name) => path.join(root, 'node_modules', name),
      },
    ),

    // Block Metro from entering SDK's own node_modules entirely.
    // SDK ships dist/ (compiled JS); its node_modules are only for tsc build.
    blockList: [new RegExp(`^${blockSdkNodeModules}/.*`)],
  },

  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
};
