# tschema [![CI](https://github.com/lukeed/tschema/workflows/CI/badge.svg)](https://github.com/lukeed/tschema/actions?query=workflow%3ACI) [![licenses](https://licenses.dev/b/npm/tschema)](https://licenses.dev/npm/tschema)

> A tiny (500b) utility to build and validate [JSON schema](https://json-schema.org/understanding-json-schema/reference) types.

## Install

This package is compatible with all JavaScript runtimes and is available on multiple registries:

- **npm** &mdash; available as [`tschema`](https://www.npmjs.com/package/tschema)
- **JSR** &mdash; available as [`@lukeed/tschema`](https://jsr.io/@lukeed/tschema)

## Usage

```ts
import * as t from 'tschema';

// Define JSON object schema
let User = t.object({
  uid: t.integer(),
  name: t.string({
    description: 'full name',
    examples: ['Alex Johnson'],
  }),
  isActive: t.boolean(),
  avatar: t.optional(
    t.string({ format: 'uri' }),
  ),
  achievements: t.tuple([
    t.number({ minimum: 0 }), // points
    t.enum(['novice', 'pro', 'expert', 'master']),
  ]),
  interests: t.array(
    t.string({
      minLength: 4,
      maxLength: 36,
    }),
  ),
  last_updated: t.integer({
    minimum: 0,
    examples: [1722642982],
    description: 'unix seconds',
  }),
}, {
  description: 'a User record',
});

// Infer its TypeScript definition:
// NOTE: names do not have to match~!
type User = t.Infer<typeof User>;
//-> {
//->   uid: number;
//->   name: string;
//->   isActive: boolean;
//->   avatar?: string | undefined;
//->   achievements: [number, "novice" | "pro" | "expert" | "master"];
//->   interests: string[];
//->   last_updated: number;
//-> }

console.log(User);
//-> {
//->   type: "object",
//->   description: "a User record",
//->   additionalProperties: false,
//->   properties: {
//->     uid: {
//->       type: "integer"
//->     },
//->     name: {
//->       type: "string",
//->       description: "full name",
//->       examples: ["Alex Johnson"]
//->     },
//->     isActive: {
//->       type: "boolean"
//->     },
//->     avatar: {
//->       type: "string",
//->       format: "uri"
//->     },
//->     achievements: {
//->       type: "array",
//->       prefixItems: [{
//->         type: "number",
//->         minimum: 0
//->       }, {
//->         enum: ["novice", "pro", "expert", "master"]
//->       }],
//->       minItems: 2,
//->       maxItems: 2
//->     },
//->     interests: {
//->       type: "array",
//->       items: {
//->         type: "string",
//->         minLength: 4,
//->         maxLength: 36
//->       }
//->     },
//->     last_updated: {
//->       type: "integer",
//->       minimum: 0,
//->       examples: [1722642982],
//->       description: "unix seconds"
//->     }
//->   },
//->   required: [
//->     "uid",
//->     "name",
//->     "isActive",
//->     "achievements",
//->     "interests",
//->     "last_updated"
//->   ]
//-> }
```

## Validation

The `tschema/validate` module compiles a schema into a validator function on first use. The validator is cached for each schema object.

```ts
import * as t from 'tschema';
import { assert, parse, validate } from 'tschema/validate';

let User = t.object({
  name: t.string({ minLength: 2 }),
  email: t.string({ format: 'email' }),
  age: t.optional(t.integer({ minimum: 0 })),
});

// Collect all errors
let result = validate(User, input);
if (result.ok) {
  result.value; //-> User
} else {
  result.errors;
  //-> [{
  //->   instanceLocation: "/email",
  //->   keywordLocation: "/properties/email/format",
  //->   error: 'must match format "email"',
  //-> }]
}

// Return the input or `undefined`
// NOTE: Stops at the first error
let user = parse(User, input);

// Throw a `ValidationError` if invalid
// NOTE: Stops at the first error
assert(User, input);
input.name; //-> string
```

Errors use the JSON Schema ["basic" output format](https://json-schema.org/draft/2020-12/json-schema-core#name-basic).

The validator supports these JSON Schema (draft 2020-12) keywords:

- **Any:** `type`, `const`, `enum`, `allOf`, `anyOf`, `oneOf`, `not`, `$ref`, `$defs`, `$id`, `$anchor`
- **Numbers:** `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`
- **Strings:** `minLength`, `maxLength`, `pattern`, `format`
- **Arrays:** `items`, `prefixItems`, `additionalItems`, `contains`, `minContains`, `maxContains`, `minItems`, `maxItems`, `uniqueItems`
- **Objects:** `properties`, `required`, `additionalProperties`, `patternProperties`, `propertyNames`, `minProperties`, `maxProperties`

All `format` values that `t.string` accepts are checked. Other keywords are ignored.

> [!NOTE]
> The validator uses `new Function` to compile schemas. Use the [compiler plugins](#compiler) if your environment does not allow `eval` (for example, with a strict Content-Security-Policy).

## Standard Schema

The `tschema/standard` module wraps a schema for libraries that accept [Standard Schema](https://standardschema.dev) or Standard JSON Schema objects.

```ts
import * as t from 'tschema';
import * as std from 'tschema/standard';

let User = std.schema(
  t.object({
    name: t.string({ minLength: 2 }),
    email: t.string({ format: 'email' }),
  }),
);

let result = User['~standard'].validate(input);
if (result.issues) {
  result.issues;
  //-> [{ message: 'must match format "email"', path: ['email'] }]
} else {
  result.value; //-> { name: string; email: string }
}

User['~standard'].jsonSchema.input({ target: 'draft-2020-12' });
//-> { type: 'object', properties: { ... }, ... }
```

The result holds a frozen copy of the schema, so later changes to the input schema do not affect it. Its validator is the same as `validate`, and it compiles on first use. The [compiler plugins](#compiler) compile `std.schema` calls ahead of time, and the bundle keeps only one copy of the schema.

The JSON Schema converter supports the `draft-2020-12` target only. Other targets throw an error.

## Compiler

The `tschema/plugins` module has [Vite](https://vite.dev) (v8+) and [Rolldown](https://rolldown.rs) plugins. They compile `validate`, `parse`, `assert`, and [`std.schema`](#standard-schema) calls ahead of time, so your bundle does not include the runtime compiler.

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { vite as tschema } from 'tschema/plugins';

export default defineConfig({
  plugins: [tschema()],
});
```

```ts
// rolldown.config.ts
import { defineConfig } from 'rolldown';
import { rolldown as tschema } from 'tschema/plugins';

export default defineConfig({
  input: 'src/index.ts',
  plugins: [tschema()],
});
```

The plugin replaces a call only when it knows the schema at build time. A schema is known when it uses only `tschema` builders and literal values. It can be a local `const`, an imported or re-exported `const`, or an inline expression. The plugin reads your code but does not run it.

```ts
import * as t from 'tschema';
import { validate } from 'tschema/validate';
import { User } from './schemas';

validate(User, input); // compiled
validate(t.array(t.string()), input); // compiled

let schema = await fetchSchema();
validate(schema, input); // runtime
```

The plugin also uses the runtime path when a schema might change. Reading a schema is fine. Anything else counts as a change: assigning to it (or into it), calling one of its methods, or passing it to a function that isn't from `tschema`. This includes changes made through another schema that holds it. A whole file uses the runtime path when it, or a file the plugin loads for it, uses `import.meta.glob` or an `import()` or `require()` with a computed path, or when such a file can't be parsed. A file that uses `eval` keeps its own schemas on the runtime path. The plugin doesn't read non-JS modules, like `.vue` files, `?raw` imports, or virtual modules, so their schemas use the runtime path too. Calling a function from such a module is fine, but a file that passes one of its values along (or changes it) uses the runtime path.

```ts
import { validate } from 'tschema/validate';
import { Post, User } from './schemas';

User.additionalProperties = true;
validate(User, input); // runtime
validate(Post, input); // runtime, because Post holds User

addRoute('/users', User);
validate(User, input); // runtime, because addRoute might change User
```

> [!IMPORTANT]
> Do not change a schema object after you create it. Build a new schema instead:
>
> ```ts
> const Signup = t.object({ ...User.properties, password: t.string() });
> ```
>
> The plugin only looks for changes in the file that calls `validate` and the files it loads to find its schemas. It may miss a change made in any other file, and then the compiled validator won't match the runtime one.
>
> Keep schemas, and any object that holds a schema, as plain data. A getter, `valueOf`, or `toJSON` that changes a schema can run without the plugin seeing it.
>
> The plugin builds your schemas with its own copy of `tschema`. Use the same `tschema` version for the plugin and your app.

## API

Please refer to the [generated API documentation](https://jsr.io/@lukeed/tschema/doc), as it's
always kept up-to-date.

> **Note:** The API is the same across all JavaScript runtimes, regardless of [installation](#install) source. Only the package's name changes.

## Benchmarks

Run with [mitata](https://github.com/evanwashere/mitata) on an AMD EPYC 9V45, using Bun 1.4.4 and Node.js 26.13.1. See the [`bench`](/bench) directory.

```sh
bun run bench
```

### Builders

| benchmark                  |       bun |      node |
| -------------------------- | --------: | --------: |
| tschema                    | 171.89 ns | 164.86 ns |
| typebox (1.4)              |   1.85 µs |   3.77 µs |
| zod-to-json-schema (zod 3) |  17.55 µs |  19.92 µs |
| zod (4.6)                  |  36.50 µs |  66.50 µs |
| zod/mini (4.6)             |  28.82 µs |  51.14 µs |
| valibot (1.6)              |   2.14 µs |   3.31 µs |
| arktype (3.0)              | 195.28 µs | 257.76 µs |

### Validation

The tschema `(aot)` rows use the output of the [compiler plugin](#compiler). They run the same generated code, but skip the schema lookup and never compile at runtime.

TypeBox (1.4) compiles the same JSON schema with `typebox/schema`. Its `Check` method is compared with `parse`, and its `Errors` method with `validate`.

Zod (4.6) and Zod Mini use an equivalent schema with `z.strictObject`. Zod has no first-error mode, so its `safeParse` is in both the "all errors" and "first error" groups. Its "compile" row is schema construction plus the first `safeParse` call.

Valibot (1.6) uses an equivalent schema with `v.strictObject` and `v.strictTuple`. Its `is` function stops at the first error, so it is compared with `parse`, and its `safeParse` function with `validate`. Its "compile" row is schema construction plus the first `safeParse` call.

ArkType (3.0) uses an equivalent schema that rejects undeclared keys. Its `allows` method is compared with `parse`, and a call to the type with `validate`. Its `(aot)` rows use the same type, precompiled by [`@ark/aot`](https://arktype.io/docs/precompile) (3.0). ArkType finds errors only when they are read, so its "all errors" rows read `issues`. ArkType caches each type by its definition and compiles it on its second call. So its "compile" row makes the type in a new scope, then calls it two times.

| benchmark                 |       bun |      node |
| ------------------------- | --------: | --------: |
| **all errors (valid)**    |           |           |
| tschema/validate          | 157.02 ns | 147.73 ns |
| tschema/validate (aot)    | 145.12 ns | 144.39 ns |
| ajv (allErrors)           | 192.90 ns | 255.20 ns |
| typebox (Errors)          |  11.97 µs |  18.56 µs |
| zod (safeParse)           |   1.21 µs |   1.37 µs |
| zod/mini (safeParse)      |   1.79 µs |   2.07 µs |
| valibot (safeParse)       | 499.11 ns | 740.08 ns |
| arktype                   | 101.02 ns |  79.42 ns |
| arktype (aot)             |  78.24 ns |  76.97 ns |
| **first error (valid)**   |           |           |
| tschema/parse             | 154.55 ns | 148.39 ns |
| tschema/parse (aot)       | 146.62 ns | 143.55 ns |
| ajv                       | 205.91 ns | 244.57 ns |
| typebox (Check)           | 279.41 ns | 272.84 ns |
| zod (safeParse)           |   1.24 µs |   1.32 µs |
| zod/mini (safeParse)      |   1.71 µs |   2.05 µs |
| valibot (is)              | 456.92 ns | 741.64 ns |
| arktype (allows)          |  80.57 ns |  73.56 ns |
| arktype (allows, aot)     |  78.39 ns |  73.95 ns |
| **all errors (invalid)**  |           |           |
| tschema/validate          | 163.00 ns | 135.73 ns |
| tschema/validate (aot)    | 154.28 ns | 131.64 ns |
| ajv (allErrors)           | 231.20 ns | 221.31 ns |
| typebox (Errors)          |  11.06 µs |  17.79 µs |
| zod (safeParse)           |   2.14 µs |   3.74 µs |
| zod/mini (safeParse)      |   3.07 µs |   5.10 µs |
| valibot (safeParse)       |   1.02 µs |   1.57 µs |
| arktype                   |   1.29 µs |   1.32 µs |
| arktype (aot)             | 338.06 ns | 756.20 ns |
| **first error (invalid)** |           |           |
| tschema/parse             |  11.05 ns |   8.23 ns |
| tschema/parse (aot)       |   5.04 ns |   4.48 ns |
| ajv                       |  38.56 ns |  52.72 ns |
| typebox (Check)           | 118.30 ns | 110.82 ns |
| zod (safeParse)           |   2.34 µs |   3.38 µs |
| zod/mini (safeParse)      |   3.23 µs |   4.87 µs |
| valibot (is)              | 112.07 ns | 134.03 ns |
| arktype (allows)          |   5.41 ns |   3.15 ns |
| arktype (allows, aot)     |   5.52 ns |   3.15 ns |
| **compile**               |           |           |
| tschema/validate          |  50.75 µs |  41.10 µs |
| tschema/validate (aot)    |         – |         – |
| typebox                   |  36.65 µs |  42.43 µs |
| zod                       | 131.48 µs | 115.87 µs |
| zod/mini                  |  28.05 µs |  56.97 µs |
| valibot                   |   3.35 µs |   2.96 µs |
| arktype                   |   1.16 ms |   1.10 ms |
| arktype (aot)             |         – |         – |
| ajv                       |   6.03 ms |   5.39 ms |

The bundle for `bench/aot.ts` (schema, data, and validators, minified) is 4.8 kB gzip with the plugin and 8.0 kB without it.

## License

MIT © [Luke Edwards](https://lukeed.com)
