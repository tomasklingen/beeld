<script lang="ts">
	import { page } from '$app/state'
	import { PERIOD_LABELS, SORTINGS, parseListingParams } from '$lib/RedditService'
	import { updateSearchParams } from '$lib/navigation'
	import { removeVisitedSub, visitedSubs } from '$lib/stores/redditHistory'

	interface SidebarLink {
		href: string
		label: string
		subs?: string[]
	}

	const currentParams = $derived(parseListingParams(page.url.searchParams))
	const showPeriod = $derived(currentParams.sorting === 'top')

	const pinnedLinks: SidebarLink[] = [
		{ href: '/r/itookapicture', label: '/r/itookapicture' },
		{ href: '/r/pics', label: '/r/pics' },
		{ href: '/r/oldschoolcool', label: '/r/oldschoolcool' },
		{ href: '/r/Pareidolia', label: '/r/Pareidolia' },
		{
			href: '/r/MinimalWallpaper+wallpaper+AbstractArt',
			label: 'Desktop Wallpapers',
			subs: ['MinimalWallpaper', 'wallpaper', 'AbstractArt'],
		},
		{
			href: '/r/Amoledbackgrounds+MobileWallpaper+iWallpaper+VerticalWallpapers',
			label: 'Mobile Wallpapers',
			subs: ['Amoledbackgrounds', 'MobileWallpaper', 'iWallpaper', 'VerticalWallpapers'],
		},
	]

	// Build a lookup from href path (without /r/ prefix) to friendly label
	const pinnedByPath = new Map(
		pinnedLinks.map((link) => [link.href.replace('/r/', '').toLowerCase(), link.label])
	)

	const filteredRecents = $derived(
		$visitedSubs.filter((item) => !pinnedByPath.has(item.sub.toLowerCase()))
	)

	function recentLabel(sub: string): string {
		return pinnedByPath.get(sub.toLowerCase()) ?? `/r/${sub}`
	}

	import { browser } from '$app/environment'

	// Initialize from localStorage if available, default to true
	let isOpen = $state(browser ? localStorage.getItem('sidebar-open') !== 'false' : true)

	function toggleSidebar() {
		isOpen = !isOpen
		document.documentElement.style.setProperty('--sidebar-width', isOpen ? '250px' : '40px')
		if (browser) {
			localStorage.setItem('sidebar-open', String(isOpen))
		}
	}

	// Set initial CSS variable
	$effect(() => {
		if (browser) {
			document.documentElement.style.setProperty('--sidebar-width', isOpen ? '250px' : '40px')
		}
	})

	$effect(() => {
		function handleKeydown(event: KeyboardEvent) {
			// Cmd+\ (Mac) or Ctrl+\ (Windows/Linux)
			if ((event.metaKey || event.ctrlKey) && event.key === '\\') {
				event.preventDefault()
				toggleSidebar()
			}
		}

		window.addEventListener('keydown', handleKeydown)

		return () => {
			window.removeEventListener('keydown', handleKeydown)
		}
	})
</script>

<aside class="sidebar" class:open={isOpen}>
	<button type="button" class="toggle-btn" onclick={toggleSidebar} aria-label="Toggle sidebar">
		{isOpen ? '←' : '→'}
	</button>

	{#if isOpen}
		<div class="listing-controls">
			<label>
				<span class="control-label">Sort</span>
				<select
					value={currentParams.sorting}
					onchange={(e) => updateSearchParams({ sorting: (e.target as HTMLSelectElement).value })}
				>
					{#each SORTINGS as s}
						<option value={s}>{s}</option>
					{/each}
				</select>
			</label>
			{#if showPeriod}
				<label>
					<span class="control-label">Period</span>
					<select
						value={currentParams.t}
						onchange={(e) => updateSearchParams({ t: (e.target as HTMLSelectElement).value })}
					>
						{#each Object.entries(PERIOD_LABELS) as [value, label]}
							<option {value}>{label}</option>
						{/each}
					</select>
				</label>
			{/if}
		</div>

		<nav>
			<ul>
				{#each pinnedLinks as link}
					<li
						class:is-group={!!link.subs}
						aria-current={page.url.pathname === link.href ? 'page' : undefined}
					>
						<a href={link.href} title={link.subs?.map((s) => `/r/${s}`).join(', ')}>
							{#if link.subs}
								<span class="group-icon">+</span>
							{/if}
							{link.label}
						</a>
					</li>
				{/each}
			</ul>

			{#if filteredRecents.length > 0}
				<h2 class="history-header">Recent</h2>
				<ul>
					{#each filteredRecents as item (item.sub)}
						<li
							class="history-item"
							aria-current={page.url.pathname === `/r/${item.sub}` ? 'page' : undefined}
						>
							<a href={`/r/${item.sub}`}>{recentLabel(item.sub)}</a>
							<button
								type="button"
								class="remove-history"
								onclick={() => removeVisitedSub(item.sub)}
								aria-label={`Remove ${recentLabel(item.sub)} from recent subreddits`}
							>
								×
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</nav>
	{/if}
</aside>

<style>
	.sidebar {
		position: fixed;
		top: 0;
		left: 0;
		height: 100vh;
		background: var(--color-bg-2);
		transition: width var(--duration-normal) ease;
		width: var(--sidebar-width);
		overflow-y: auto;
		overflow-x: hidden;
		z-index: 1000;
		box-shadow: 2px 0 5px var(--overlay-white-medium);
	}

	.toggle-btn {
		position: sticky;
		top: 0;
		width: var(--sidebar-width-collapsed);
		height: var(--sidebar-width-collapsed);
		background: var(--color-bg-2);
		border: none;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: var(--font-size-lg);
		color: var(--color-text);
		z-index: 1;
		border-bottom: var(--border-thin) solid var(--overlay-white-medium);
	}

	.toggle-btn:hover {
		background: var(--color-theme-1);
		color: white;
	}

	.listing-controls {
		display: flex;
		gap: var(--space-xs);
		padding: var(--space-sm) var(--space-md);
		border-bottom: var(--border-thin) solid var(--overlay-white-medium);
	}

	.listing-controls label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		flex: 1;
	}

	.control-label {
		font-size: 0.6rem;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		opacity: var(--opacity-subtle);
	}

	.listing-controls select {
		width: 100%;
		background: var(--overlay-white-light);
		color: var(--color-text);
		border: var(--border-thin) solid var(--overlay-white-strong);
		border-radius: var(--radius-base);
		padding: 0.3rem var(--space-xs);
		font-size: var(--font-size-sm);
		cursor: pointer;
	}

	.listing-controls select:hover {
		border-color: var(--overlay-white-hover);
	}

	nav {
		padding: var(--space-xs) 0;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	li {
		position: relative;
	}

	li[aria-current='page']::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		width: var(--border-indicator);
		background: var(--color-theme-1);
	}

	li[aria-current='page'] a {
		background: rgba(var(--color-theme-1-rgb, 255, 62, 0), 0.1);
	}

	li a {
		display: block;
		padding: var(--space-sm) var(--space-md);
		color: var(--color-text);
		text-decoration: none;
		transition: all var(--duration-fast) ease;
		font-size: var(--font-size-base);
	}

	li a:hover {
		background: var(--overlay-white-light);
		color: var(--color-theme-1);
	}

	.group-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.2em;
		height: 1.2em;
		border-radius: var(--radius-sm);
		background: var(--overlay-white-medium);
		font-size: 0.7em;
		font-weight: 700;
		margin-right: 0.4rem;
		flex-shrink: 0;
	}

	.history-header {
		font-size: 0.6rem;
		font-weight: normal;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		padding: var(--space-sm) var(--space-md) 0.25rem;
		margin: var(--space-xs) 0 0 0;
		opacity: var(--opacity-subtle);
		border-top: var(--border-thin) solid var(--overlay-white-light);
	}

	.history-item {
		display: flex;
		align-items: center;
	}

	.history-item a {
		flex: 1;
		padding-right: 0;
	}

	.remove-history {
		border: 0;
		background: transparent;
		color: var(--color-text);
		cursor: pointer;
		font-size: var(--font-size-lg);
		line-height: 1;
		padding: var(--space-sm) var(--space-md);
		opacity: var(--opacity-subtle);
		transition: all var(--duration-fast) ease;
	}

	.remove-history:hover {
		color: var(--color-theme-1);
		opacity: 1;
	}
</style>
