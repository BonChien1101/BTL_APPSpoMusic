module.exports = ({ config }) => {
  if (process.env.EXPO_GO_CHANNEL === "1") {
    const nextUpdates = { ...(config.updates || {}) };
    delete nextUpdates.requestHeaders;
    return {
      ...config,
      runtimeVersion: { policy: "sdkVersion" },
      updates: nextUpdates,
    };
  }
  return config;
};

