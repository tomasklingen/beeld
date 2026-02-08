import { goto } from '$app/navigation'
import { page } from '$app/state'
import { DEFAULT_PERIOD, DEFAULT_SORTING } from '$lib/RedditService'

/** Update URL search params, omitting values that match defaults. Triggers SvelteKit navigation. */
export function updateSearchParams(params: Record<string, string>) {
	const searchParams = new URLSearchParams(page.url.searchParams)
	for (const [key, value] of Object.entries(params)) {
		searchParams.set(key, value)
	}
	if (searchParams.get('sorting') === DEFAULT_SORTING) searchParams.delete('sorting')
	if (searchParams.get('t') === DEFAULT_PERIOD) searchParams.delete('t')

	const query = searchParams.toString()
	void goto(`${page.url.pathname}${query ? `?${query}` : ''}`)
}
