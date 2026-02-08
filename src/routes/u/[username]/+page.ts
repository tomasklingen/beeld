import { fetchListing } from '$lib/RedditService'
import { error } from '@sveltejs/kit'
import type { PageLoadEvent } from './$types'

export async function load({ params, fetch }: PageLoadEvent) {
	const { username } = params

	try {
		const data = await fetchListing({ username }, fetch)
		return { username, ...data }
	} catch (err) {
		error(500, err instanceof Error ? err.message : 'Failed to load user data')
	}
}
