module.exports = {
  presets: [
    [
      "next/babel",
      {
        "preset-react": { runtime: "automatic" },
        "preset-typescript": {
          allowNamespaces: true,
          allExtensions: true,
          isTSX: true,
        },
      },
    ],
  ],
  plugins: [
    "@babel/plugin-transform-private-methods",
  ],
};
