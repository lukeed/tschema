import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { bench, group, run, summary } from 'mitata';
import Schema from 'typebox/schema';
import { is, safeParse } from 'valibot';
import * as v from '../npm/validate.mjs';
import { aot, INVALID, User, VALID } from './dist/aot.mjs';
import * as arktype from './dist/arktype.mjs';
import * as arktypeAot from './dist/arktype.aot.mjs';
import * as valibot from './dist/valibot.mjs';
import * as zod from './dist/zod.mjs';

const ajv = new Ajv2020({ allErrors: true });
const ajvFirst = new Ajv2020();
addFormats(ajv);
addFormats(ajvFirst);

const all = ajv.compile(User);
const first = ajvFirst.compile(User);
const typebox = Schema.Compile(User);
const Zod = zod.full();
const ZodMini = zod.mini();
const Valibot = valibot.user();
const ArkType = arktype.user();
const ArkTypeAot = arktypeAot.User;

for (let i = 0; i < 1e5; i++) {
	for (let input of [VALID, INVALID]) {
		v.validate(User, input);
		v.parse(User, input);
		aot.validate(input);
		aot.parse(input);
		all(input);
		first(input);
		typebox.Check(input);
		typebox.Errors(input);
		Zod.safeParse(input);
		ZodMini.safeParse(input);
		safeParse(Valibot, input);
		is(Valibot, input);
		let out = ArkType(input);
		if (out instanceof arktype.ArkErrors) out.issues;
		ArkType.allows(input);
		out = ArkTypeAot(input);
		if (out instanceof arktypeAot.ArkErrors) out.issues;
		ArkTypeAot.allows(input);
	}
}

for (let [label, input] of [
	['valid', VALID],
	['invalid', INVALID],
] as const) {
	group(`all errors (${label})`, () => {
		summary(() => {
			bench('tschema/validate', () => v.validate(User, input)).baseline();
			bench('tschema/validate (aot)', () => aot.validate(input));
			bench('ajv (allErrors)', () => all(input));
			bench('typebox (Errors)', () => typebox.Errors(input));
			bench('zod (safeParse)', () => Zod.safeParse(input));
			bench('zod/mini (safeParse)', () => ZodMini.safeParse(input));
			bench('valibot (safeParse)', () => safeParse(Valibot, input));
			bench('arktype', () => {
				let out = ArkType(input);
				return out instanceof arktype.ArkErrors ? out.issues : out;
			});
			bench('arktype (aot)', () => {
				let out = ArkTypeAot(input);
				return out instanceof arktypeAot.ArkErrors ? out.issues : out;
			});
		});
	});

	group(`first error (${label})`, () => {
		summary(() => {
			bench('tschema/parse', () => v.parse(User, input)).baseline();
			bench('tschema/parse (aot)', () => aot.parse(input));
			bench('ajv', () => first(input));
			bench('typebox (Check)', () => typebox.Check(input));
			bench('zod (safeParse)', () => Zod.safeParse(input));
			bench('zod/mini (safeParse)', () => ZodMini.safeParse(input));
			bench('valibot (is)', () => is(Valibot, input));
			bench('arktype (allows)', () => ArkType.allows(input));
			bench('arktype (allows, aot)', () => ArkTypeAot.allows(input));
		});
	});
}

group('compile', () => {
	summary(() => {
		bench('tschema/validate', () => v.validate({ ...User }, VALID)).baseline();
		bench('typebox', () => Schema.Compile({ ...User }));
		bench('zod', () => zod.full().safeParse(VALID));
		bench('zod/mini', () => zod.mini().safeParse(VALID));
		bench('valibot', () => safeParse(valibot.user(), VALID));
		bench('arktype', () => {
			let schema = arktype.user();
			schema(VALID);
			return schema(VALID);
		});
		bench('ajv', () =>
			new Ajv2020().compile({
				...User,
				properties: { ...User.properties, email: { type: 'string' }, avatar: { type: 'string' } },
			}),
		);
	});
});

await run();
