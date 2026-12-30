export default {
  preset: "jest-preset-angular",
  testEnvironment: "jsdom",
  moduleFileExtensions: ["ts", "html", "js", "json"],
  moduleNameMapper: {
    "^src/(.*)$": "<rootDir>/src/$1",
  },
  setupFilesAfterEnv: ["<rootDir>/setup-jest.ts"],
  transform: {
    // Las plantillas (.html) se cargan como texto para poder probar
    // componentes que usan templateUrl.
    "^.+\\.(ts|js|mjs|html|svg)$": [
      "jest-preset-angular",
      {
        tsconfig: "<rootDir>/tsconfig.spec.json",
        stringifyContentPathRegex: "\\.(html|svg)$",
      },
    ],
  },
  testMatch: ["**/+(*.)+(spec).+(ts)"],
};
