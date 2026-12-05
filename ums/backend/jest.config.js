module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testTimeout: 120000,
  roots: ["<rootDir>/tests"],
  globals: {},
  transform: { "^.+\\.ts$": ["ts-jest", { diagnostics: false }] },
};
