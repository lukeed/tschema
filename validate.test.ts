import { describe, expect, it } from 'bun:test';
import * as t from './mod';
import { assert, parse, validate, ValidationError } from './validate';
import * as suite from './scripts/suite';

const User = t.object({
	name: t.string({ minLength: 2 }),
	age: t.optional(t.integer({ minimum: 0 })),
	tags: t.array(t.string(), { uniqueItems: true }),
	role: t.enum(['admin', 'user']),
});

describe('validate', () => {
	it('should return the input when valid', () => {
		let input = { name: 'lukeed', tags: ['a'], role: 'admin' as const };
		let result = validate(User, input);
		expect(result).toStrictEqual({ ok: true, value: input });
		expect(result.ok && result.value === input).toBe(true);
	});

	it('should return all errors', () => {
		let result = validate(User, { name: 'x', age: -1, tags: ['a', 'a', 1], extra: true });
		expect(result).toStrictEqual({
			ok: false,
			errors: [
				{
					instanceLocation: '/name',
					keywordLocation: '/properties/name/minLength',
					error: 'must NOT have fewer than 2 characters',
				},
				{
					instanceLocation: '/age',
					keywordLocation: '/properties/age/minimum',
					error: 'must be >= 0',
				},
				{
					instanceLocation: '/tags/2',
					keywordLocation: '/properties/tags/items/type',
					error: 'must be string',
				},
				{
					instanceLocation: '/tags',
					keywordLocation: '/properties/tags/uniqueItems',
					error: 'must NOT have duplicate items',
				},
				{
					instanceLocation: '',
					keywordLocation: '/required',
					error: 'must have required property "role"',
				},
				{
					instanceLocation: '/extra',
					keywordLocation: '/additionalProperties',
					error: 'is not allowed',
				},
			],
		});
	});

	it('should reject undeclared keys beside any number of properties', () => {
		let error = {
			instanceLocation: '/extra',
			keywordLocation: '/additionalProperties',
			error: 'is not allowed',
		};
		for (let n of [3, 32, 33]) {
			let keys = Array.from({ length: n }, (_, i) => 'k' + i);
			let props = Object.fromEntries(keys.map((k) => [k, t.integer()]));
			let input = Object.fromEntries(keys.map((k, i) => [k, i]));
			let patterned = t.object(props, { patternProperties: { '^x-': t.string() } });
			for (let schema of [t.object(props), patterned]) {
				expect(parse(schema, input)).toBe(input);
				expect(parse(schema, { ...input, extra: 1 })).toBeUndefined();
				expect(validate(schema, { ...input, extra: 1 })).toStrictEqual({
					ok: false,
					errors: [error],
				});
			}
			expect(parse(patterned, { ...input, 'x-id': 'a' })).toBeDefined();
			expect(parse(patterned, { ...input, 'x-id': 1 })).toBeUndefined();
		}
	});

	it('should match emails on both sides of the short fast path', () => {
		let Email = t.string({ format: 'email' });
		let cases: [input: string, valid: boolean][] = [
			['Support_1@Example-Corp.COM', true],
			['a--b@example.com', true],
			['a@exam--ple.com', true],
			['a@ab--c.com', false],
			['a@xn--bcher-kva.example', true],
			['a@-example.com', false],
			['a@example-.com', false],
			['a@example..com', false],
			['a@example.com.', false],
			['a@1.2.3.4', true],
			[`a@${'b'.repeat(58)}.com`, true],
			[`a@${'b'.repeat(62)}`, true],
			[`a@${'b'.repeat(59)}.com`, true],
			[`a@${'b'.repeat(63)}.com`, true],
			[`a@${'b'.repeat(64)}.com`, false],
			[`${'a'.repeat(52)}@example.com`, true],
			[`${'a'.repeat(53)}@example.com`, true],
			[`${'a'.repeat(53)}@ex--ample.com`, false],
		];
		for (let [input, valid] of cases) {
			expect([input, parse(Email, input) !== undefined]).toStrictEqual([input, valid]);
		}
	});

	it('should report the type error only', () => {
		expect(validate(User, [])).toStrictEqual({
			ok: false,
			errors: [
				{
					instanceLocation: '',
					keywordLocation: '/type',
					error: 'must be object',
				},
			],
		});
	});

	it('should escape instance locations', () => {
		let schema = t.dict(t.integer());
		let result = validate(schema, { 'a/b~c': 1.5 });
		expect(result.ok ? [] : result.errors.map((e) => e.instanceLocation)).toStrictEqual([
			'/a~1b~0c',
		]);
	});

	it('should resolve recursive schemas', () => {
		let Tree = t.recursive('Tree', (self) =>
			t.object({
				value: t.string(),
				children: t.array(self),
			}),
		);

		let tree = { value: 'a', children: [{ value: 'b', children: [{ value: 'c', children: [] }] }] };
		expect(validate(Tree, tree).ok).toStrictEqual(true);

		let result = validate(Tree, {
			value: 'a',
			children: [{ value: 'b', children: [{ value: 3, children: [] }] }],
		});
		expect(result).toStrictEqual({
			ok: false,
			errors: [
				{
					instanceLocation: '/children/0/children/0/value',
					keywordLocation:
						'/properties/children/items/$ref/properties/children/items/$ref/properties/value/type',
					error: 'must be string',
				},
			],
		});
	});

	it('should resolve embedded recursive schemas', () => {
		let Tree = t.recursive('Tree', (self) => t.object({ children: t.array(self) }));
		let Forest = t.object({ a: Tree, b: t.array(Tree) });
		expect(
			validate(Forest, { a: { children: [] }, b: [{ children: [{ children: [] }] }] }).ok,
		).toStrictEqual(true);
		expect(validate(Forest, { a: { children: [] }, b: [{ children: [{}] }] }).ok).toStrictEqual(
			false,
		);
	});

	it('should validate compositions', () => {
		let schema = t.object({
			id: t.any(t.string({ format: 'uuid' }), t.integer({ minimum: 1 })),
			kind: t.one(t.constant('a'), t.constant('b')),
			not: t.not(t.null()),
		});

		expect(validate(schema, { id: 1, kind: 'a', not: 0 }).ok).toStrictEqual(true);
		expect(
			validate(schema, { id: '00000000-0000-0000-0000-000000000000', kind: 'b', not: '' }).ok,
		).toStrictEqual(true);

		let result = validate(schema, { id: 'x', kind: 'c', not: null });
		expect(result.ok ? [] : result.errors.map((e) => e.keywordLocation)).toStrictEqual([
			'/properties/id/anyOf',
			'/properties/kind/oneOf',
			'/properties/not/not',
		]);
	});

	it('should treat inherited keys as missing', () => {
		let schema = t.object({ toString: t.string() });
		expect(validate(schema, {}).ok).toStrictEqual(false);
		expect(validate(schema, { toString: 'x' }).ok).toStrictEqual(true);
	});

	it('should throw on unresolved references', () => {
		expect(() => validate({ $ref: '#/$defs/missing' } as t.Type, 1)).toThrow('Unresolved $ref');
	});

	it('should ignore unknown formats named like Object members', () => {
		for (let format of ['constructor', 'toString', '__proto__']) {
			let schema: t.Type = JSON.parse(`{ "type": "string", "format": "${format}" }`);
			expect(validate(schema, 'x').ok).toStrictEqual(true);
		}
	});

	it('should compare constants with own __proto__ keys', () => {
		let schema: t.Type = JSON.parse('{ "const": { "__proto__": 1 } }');
		expect(validate(schema, {}).ok).toStrictEqual(false);
		expect(validate(schema, JSON.parse('{ "__proto__": 1 }')).ok).toStrictEqual(true);
	});
});

describe('parse', () => {
	it('should return the input when valid', () => {
		let input = { name: 'lukeed', tags: [], role: 'user' as const };
		expect(parse(User, input)).toStrictEqual(input);
	});

	it('should return undefined when invalid', () => {
		expect(parse(User, { name: 'lukeed', tags: [], role: 'other' })).toStrictEqual(undefined);
		expect(parse(User, null)).toStrictEqual(undefined);
	});
});

describe('assert', () => {
	it('should not throw when valid', () => {
		let input: unknown = { name: 'lukeed', tags: [], role: 'user' };
		assert(User, input);
		expect(input.name).toStrictEqual('lukeed');
	});

	it('should throw the first error', () => {
		let err: unknown;
		try {
			assert(User, { name: 1, tags: 2 });
		} catch (e) {
			err = e;
		}
		expect(err).toBeInstanceOf(ValidationError);
		expect(err).toMatchObject({
			name: 'ValidationError',
			message: '/name must be string',
			instanceLocation: '/name',
			keywordLocation: '/properties/name/type',
		});
	});

	it('should throw for the root value', () => {
		expect(() => assert(User, 'x')).toThrow('must be object');
	});
});

for (let [file, groups] of await suite.load()) {
	describe(file, () => {
		for (let group of groups) {
			for (let test of group.tests) {
				it(`${group.description} :: ${test.description}`, () => {
					let result = validate(group.schema, test.data);
					expect(result.ok).toStrictEqual(test.valid);
					expect(result.ok || result.errors.length > 0).toStrictEqual(true);
					expect(
						parse(group.schema, test.data) !== undefined || test.data === undefined,
					).toStrictEqual(test.valid);
				});
			}
		}
	});
}
