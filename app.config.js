export default ({ config }) => {
  const isDev = process.env.APP_VARIANT === "development";

  return {
    ...config,

    name: isDev ? "GPS Tracker DEV" : "GPS Tracker",

    scheme: isDev ? "algamontracker-dev" : "algamontracker",

    android: {
      ...config.android,

      package: isDev
        ? "com.wafool420.AlgamonTracker.dev"
        : "com.wafool420.AlgamonTracker",
    },
  };
};
