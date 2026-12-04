import { scope } from 'arktype';

export { ArkErrors } from 'arktype';

/**
 * The bench `User` schema, built with ArkType in a new scope, so its type cache never hits.
 */
export function user() {
	return scope({}).type({
		'+': 'reject',
		uid: 'number.integer',
		name: '1 <= string <= 64',
		email: 'string.email',
		isActive: 'boolean',
		'avatar?': 'string.url',
		achievements: ['number >= 0', "'novice' | 'pro' | 'expert' | 'master'"],
		interests: '(4 <= string <= 36)[]',
		address: {
			'+': 'reject',
			street: 'string',
			city: 'string',
			zip: /^\d{5}$/,
		},
		last_updated: 'number.integer >= 0',
	});
}
