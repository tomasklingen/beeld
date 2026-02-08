import { fetchListing, parseListingParams } from '$lib/RedditService'
import { error } from '@sveltejs/kit'
import type { PageLoadEvent } from './$types'

export async function load({ params, url, fetch }: PageLoadEvent) {
	const { username } = params
	const { sorting, t } = parseListingParams(url.searchParams)

	try {
		const data = await fetchListing({ username, sorting, t }, fetch)
		return { username, sorting, t, ...data }
	} catch (err) {
		error(500, err instanceof Error ? err.message : 'Failed to load user data')
	}
}
