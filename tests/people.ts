import { AuthorizerSystem, definePlugin, provide } from '@pacha-cms/core';

/** The plugin that knows about people, as the tests need it: whoever is in `admins` may do what the permission the plugin asks for allows. */
export function people(admins: string[] = []) {
	return definePlugin({
		name: 'people',
		systems: [
			provide(AuthorizerSystem, () => ({ can: async (user) => admins.includes(user.email) }))
		]
	});
}
