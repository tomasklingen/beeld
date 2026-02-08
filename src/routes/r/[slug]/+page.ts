import { fetchListing } from '$lib/RedditService'
import { error } from '@sveltejs/kit'
import type { PageLoadEvent } from './$types'

export async function load({ params, fetch }: PageLoadEvent) {
	const { slug } = params

	try {
		const data = await fetchListing({ subReddit: slug }, fetch)
		return { sub: slug, ...data }
	} catch (err) {
		error(500, err instanceof Error ? err.message : 'Failed to load subreddit')
	}
}
