import * as v from 'valibot';

/**
 * The bench `User` schema, built with Valibot.
 */
export function user() {
	return v.strictObject({
		uid: v.pipe(v.number(), v.integer()),
		name: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
		email: v.pipe(v.string(), v.email()),
		isActive: v.boolean(),
		avatar: v.optional(v.pipe(v.string(), v.url())),
		achievements: v.strictTuple([
			v.pipe(v.number(), v.minValue(0)),
			v.picklist(['novice', 'pro', 'expert', 'master']),
		]),
		interests: v.array(v.pipe(v.string(), v.minLength(4), v.maxLength(36))),
		address: v.strictObject({
			street: v.string(),
			city: v.string(),
			zip: v.pipe(v.string(), v.regex(/^\d{5}$/)),
		}),
		last_updated: v.pipe(v.number(), v.integer(), v.minValue(0)),
	});
}
