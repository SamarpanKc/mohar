module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Inlines Drizzle's .sql migrations as strings.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
