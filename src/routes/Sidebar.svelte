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

			{#if $visitedSubs.length > 0}
				<h2 class="history-header">Recent</h2>
				<ul>
					{#each $visitedSubs as item (item.sub)}
						<li
							class="history-item"
							aria-current={page.url.pathname === `/r/${item.sub}` ? 'page' : undefined}
						>
							<a href={`/r/${item.sub}`}>/r/{item.sub}</a>
							<button
								type="button"
								class="remove-history"
								onclick={() => removeVisitedSub(item.sub)}
								aria-label={`Remove /r/${item.sub} from recent subreddits`}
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
		transition: width 0.3s ease;
		width: var(--sidebar-width, 250px);
		overflow-y: auto;
		overflow-x: hidden;
		z-index: 1000;
		box-shadow: 2px 0 5px rgba(0, 0, 0, 0.1);
	}

	.toggle-btn {
		position: sticky;
		top: 0;
		width: 40px;
		height: 40px;
		background: var(--color-bg-2);
		border: none;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 1.2rem;
		color: var(--color-text);
		z-index: 1;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}

	.toggle-btn:hover {
		background: var(--color-theme-1);
		color: white;
	}

	.listing-controls {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}

	.listing-controls label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.control-label {
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		opacity: 0.7;
		min-width: 3rem;
	}

	.listing-controls select {
		flex: 1;
		background: rgba(255, 255, 255, 0.05);
		color: var(--color-text);
		border: 1px solid rgba(255, 255, 255, 0.15);
		border-radius: 4px;
		padding: 0.35rem 0.5rem;
		font-size: 0.85rem;
		cursor: pointer;
	}

	.listing-controls select:hover {
		border-color: rgba(255, 255, 255, 0.3);
	}

	nav {
		padding: 0.5rem 0;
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
		width: 3px;
		background: var(--color-theme-1);
	}

	li[aria-current='page'] a {
		background: rgba(var(--color-theme-1-rgb, 255, 62, 0), 0.1);
	}

	li a {
		display: block;
		padding: 0.75rem 1rem;
		color: var(--color-text);
		text-decoration: none;
		transition: all 0.2s ease;
		font-size: 0.9rem;
	}

	li a:hover {
		background: rgba(255, 255, 255, 0.05);
		color: var(--color-theme-1);
	}

	.group-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.2em;
		height: 1.2em;
		border-radius: 3px;
		background: rgba(255, 255, 255, 0.1);
		font-size: 0.7em;
		font-weight: 700;
		margin-right: 0.4rem;
		flex-shrink: 0;
	}

	.history-header {
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.1em;
		padding: 0 1rem;
		margin: 0.75rem 0 0.25rem 0;
		opacity: 0.7;
		border-top: 1px solid rgba(255, 255, 255, 0.1);
		padding-top: 0.75rem;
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
		font-size: 1.2rem;
		line-height: 1;
		padding: 0.75rem 1rem;
		opacity: 0.5;
		transition: all 0.2s ease;
	}

	.remove-history:hover {
		color: var(--color-theme-1);
		opacity: 1;
	}
</style>
