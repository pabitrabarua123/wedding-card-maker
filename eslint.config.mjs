import parser from "@typescript-eslint/parser"

export default [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "out/**", "build/**"] },
  {
    files: ["**/*.{ts,tsx,mjs}"],
    languageOptions: { parser },
    rules: {
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-duplicate-case": "error",
      "no-fallthrough": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
      "no-constant-condition": "error",
      "no-async-promise-executor": "error",
      "no-implicit-coercion": "off",
      "valid-typeof": "error",
      "no-self-assign": "error",
      "no-unsafe-optional-chaining": "error",
      "no-unused-labels": "error",
      "no-empty": "error",
    },
  },
]
