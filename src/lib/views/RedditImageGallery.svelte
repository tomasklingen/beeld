<script lang="ts">
	import {
		fetchListing,
		getGalleryImageUrl,
		type ListPeriod,
		type ListSorting,
		type ListingRequest,
	} from '$lib/RedditService'
	import type { RedditPost } from '$lib/types/reddit'
	import { hasMediaContent } from '$lib/types/reddit'
	import Image from './Image.svelte'
	import Post from './Post.svelte'
	import PostDescription from './PostDescription.svelte'

	const PERIODS: ListPeriod[] = ['hour', 'day', 'week', 'month', 'year', 'all']
	const PERIOD_LABELS: Record<ListPeriod, string> = {
		hour: 'past hour',
		day: 'today',
		week: 'this week',
		month: 'this month',
		year: 'this year',
		all: 'all time',
	}

	let {
		posts,
		title,
		url,
		showSub = false,
		showUsername = true,
		initialAfter = undefined,
		initialHasMore = false,
		source,
		sorting = 'top',
		t = 'week',
	}: {
		posts: RedditPost[]
		title: string
		url: string
		showSub?: boolean
		showUsername?: boolean
		initialAfter?: string | undefined
		initialHasMore?: boolean
		source: Pick<ListingRequest, 'subReddit' | 'username'>
		sorting?: ListSorting
		t?: ListPeriod
	} = $props()

	let fullScreenPost = $state<RedditPost | null>(null)
	let currentGalleryIndex = $state(0)
	let allPosts = $state<RedditPost[]>([])
	let nextAfter = $state<string | undefined>(undefined)
	let hasMore = $state(false)
	let isLoading = $state(false)
	let reachedEnd = $state(false)
	let loadError = $state(false)
	let currentPeriod = $state<ListPeriod>('week')

	const showPeriod = $derived(sorting === 'top')
	const nextPeriod = $derived.by<ListPeriod | null>(() => {
		const idx = PERIODS.indexOf(currentPeriod)
		return idx < PERIODS.length - 1 ? PERIODS[idx + 1] : null
	})

	// Sync allPosts with posts prop when navigating to new subreddit
	$effect(() => {
		allPosts = posts
		nextAfter = initialAfter
		hasMore = initialHasMore
		reachedEnd = false
		loadError = false
		currentPeriod = t
	})

	let sectionElement = $state<HTMLElement>()
	let columnCount = $state(5)
	let columns = $state<RedditPost[][]>([])
	let resizeTimeout = 0
	let scrollSentinel = $state<HTMLElement>()
	let observer: IntersectionObserver | undefined = undefined

	// Update column count on mount
	$effect(() => {
		if (sectionElement) {
			const containerWidth = sectionElement.offsetWidth
			const minColumnWidth = 400 // 25em ≈ 400px
			columnCount = Math.max(1, Math.min(5, Math.floor(containerWidth / minColumnWidth)))
		}
	})

	// Distribute posts into columns using height-based placement
	$effect(() => {
		const newColumns = Array.from({ length: columnCount }, () => [] as RedditPost[])
		const columnHeights = Array.from({ length: columnCount }, () => 0)

		filteredPosts.forEach((post) => {
			// Use image dimensions for height estimation
			let estimatedHeight = 300
			if (post.type === 'image' && post.preview?.images?.[0]?.source) {
				const { width, height } = post.preview.images[0].source
				estimatedHeight = (height / width) * 400 + 100 // Add margin for caption
			}

			// Find column with shortest estimated height
			const shortestIndex = columnHeights.indexOf(Math.min(...columnHeights))
			newColumns[shortestIndex].push(post)
			columnHeights[shortestIndex] += estimatedHeight
		})

		columns = newColumns
	})

	const imgPostFilter = (post: RedditPost) => {
		return hasMediaContent(post)
	}

	const filteredPosts = $derived(allPosts.filter(imgPostFilter))

	$effect(() => {
		console.log(`Displaying ${filteredPosts.length} media items out of ${allPosts.length}.`)
	})

	$effect(() => {
		const typeCounts = allPosts.reduce(
			(acc, post) => {
				acc[post.type] = (acc[post.type] || 0) + 1
				return acc
			},
			{} as Record<string, number>
		)
		console.table(typeCounts)
	})

	const fetchPosts = (after?: string) =>
		fetchListing({
			...source,
			sorting,
			t: currentPeriod,
			limit: 30,
			after,
		})

	const loadMore = async () => {
		if (isLoading || !hasMore || !nextAfter || loadError) return

		isLoading = true
		try {
			const data = await fetchPosts(nextAfter)
			allPosts = [...allPosts, ...data.posts]
			nextAfter = data.after
			hasMore = data.hasMore
			if (!data.hasMore) reachedEnd = true
		} catch (error) {
			console.error('Error loading more posts:', error)
			loadError = true
			hasMore = false
		} finally {
			isLoading = false
		}
	}

	const switchPeriod = async (period: ListPeriod) => {
		currentPeriod = period
		isLoading = true
		reachedEnd = false
		loadError = false

		try {
			const data = await fetchPosts()
			allPosts = data.posts
			nextAfter = data.after
			hasMore = data.hasMore
			if (!data.hasMore) reachedEnd = true
		} catch (error) {
			console.error('Error switching period:', error)
			loadError = true
			hasMore = false
		} finally {
			isLoading = false
		}

		window.scrollTo({ top: 0, behavior: 'smooth' })
	}

	const onPostClick = (post: RedditPost) => {
		console.log(post)
		fullScreenPost = post
		currentGalleryIndex = 0
	}
	const onModalHide = () => {
		fullScreenPost = null
	}

	const getGalleryImages = (post: RedditPost) => {
		if (post.type !== 'gallery' || !post.gallery_data?.items || !post.media_metadata) {
			return []
		}

		return post.gallery_data.items
			.map((item) => {
				const imageData = post.media_metadata![item.media_id]
				if (!imageData?.s?.u) return null
				return {
					url: imageData.s.u.replace(/amp;/g, ''),
					id: item.media_id,
				}
			})
			.filter((v) => !!v)
	}

	const getCurrentGalleryImage = () => {
		if (!fullScreenPost || fullScreenPost.type !== 'gallery') return null
		const images = getGalleryImages(fullScreenPost)
		return images[currentGalleryIndex]
	}

	const getNextGalleryImage = () => {
		if (!fullScreenPost || fullScreenPost.type !== 'gallery') return null
		const images = getGalleryImages(fullScreenPost)
		const nextIndex = currentGalleryIndex + 1
		return nextIndex < images.length ? images[nextIndex] : null
	}

	const getPrevGalleryImage = () => {
		if (!fullScreenPost || fullScreenPost.type !== 'gallery') return null
		const images = getGalleryImages(fullScreenPost)
		const prevIndex = currentGalleryIndex - 1
		return prevIndex >= 0 ? images[prevIndex] : null
	}

	$effect(() => {
		fixateScrolling(!!fullScreenPost)
	})

	function fixateScrolling(modalVisible: boolean) {
		if (typeof window !== 'undefined') {
			document.body.classList.toggle('modal-open', modalVisible)
		}
	}

	const onKeydown = (e: KeyboardEvent) => {
		switch (e.key) {
			case 'Escape':
				fullScreenPost = null
				break
			case 'ArrowRight':
				navigateGallery()
				break
			case 'ArrowLeft':
				navigateGallery(-1)
				break
		}
	}

	const navigateGallery = (offset = 1) => {
		if (!fullScreenPost) return

		if (fullScreenPost.type === 'gallery') {
			const images = getGalleryImages(fullScreenPost)

			if (images.length > 1) {
				if (offset > 0 && currentGalleryIndex < images.length - 1) {
					currentGalleryIndex += 1
				} else if (offset < 0 && currentGalleryIndex > 0) {
					currentGalleryIndex -= 1
				} else {
					const currentIndex = filteredPosts.indexOf(fullScreenPost)
					const nextPost = filteredPosts.at((currentIndex + offset) % filteredPosts.length)
					if (nextPost) {
						currentGalleryIndex = 0
						fullScreenPost = nextPost
					}
				}
			}
		} else if (fullScreenPost.type === 'image') {
			const currentIndex = filteredPosts.indexOf(fullScreenPost)
			const nextPost = filteredPosts.at((currentIndex + offset) % filteredPosts.length)
			if (nextPost) {
				fullScreenPost = nextPost
			}
		}
	}

	// Setup infinite scroll observer
	$effect(() => {
		if (scrollSentinel && hasMore) {
			observer = new IntersectionObserver(
				(entries) => {
					const entry = entries[0]
					if (entry.isIntersecting && !isLoading && hasMore && nextAfter) {
						loadMore()
					}
				},
				{
					rootMargin: '100px',
				}
			)

			observer.observe(scrollSentinel)

			return () => {
				observer?.disconnect()
			}
		}
		return undefined
	})
</script>

<header class="page-header">
	<h1><a href={url}>{title}</a></h1>
	{#if showPeriod}
		<span class="period-label">{PERIOD_LABELS[currentPeriod]}</span>
	{/if}
</header>
<section bind:this={sectionElement}>
	{#each columns as column}
		<div class="column">
			{#each column as post (post.id)}
				<div class="post">
					<Post {post} {showSub} {showUsername} onclick={() => onPostClick(post)} />
				</div>
			{/each}
		</div>
	{/each}
</section>

{#if hasMore}
	<div class="scroll-sentinel" bind:this={scrollSentinel}>
		{#if isLoading}
			<div class="loading-indicator">Loading...</div>
		{/if}
	</div>
{:else if loadError}
	<div class="end-indicator">
		<span class="end-line"></span>
		<span class="end-text">Failed to load more</span>
		<span class="end-line"></span>
	</div>
{:else if reachedEnd}
	{@const next = nextPeriod}
	<div class="end-indicator">
		<span class="end-line"></span>
		<span class="end-text">
			{#if next}
				That's all for {PERIOD_LABELS[currentPeriod]}
			{:else}
				You've reached the end
			{/if}
		</span>
		<span class="end-line"></span>
	</div>
	{#if next}
		<div class="next-period">
			<button class="next-period-btn" onclick={() => switchPeriod(next)}>
				Browse top of {PERIOD_LABELS[next]}
			</button>
		</div>
	{/if}
{/if}

<svelte:window
	onkeydown={onKeydown}
	onresize={() => {
		clearTimeout(resizeTimeout)
		resizeTimeout = setTimeout(() => {
			if (sectionElement) {
				const containerWidth = sectionElement.offsetWidth
				const minColumnWidth = 400
				const newColumnCount = Math.max(1, Math.min(5, Math.floor(containerWidth / minColumnWidth)))
				if (newColumnCount !== columnCount) {
					columnCount = newColumnCount
				}
			}
		}, 50)
	}}
/>

{#if fullScreenPost}
	<div
		class="backdrop"
		onclick={(event) => {
			const target = event.target as HTMLElement
			// Don't dismiss if clicking on images or gallery preview elements
			if (target.tagName === 'IMG' || target.closest('.gallery-preview')) {
				return
			}
			onModalHide()
		}}
		role="button"
		tabindex="0"
		onkeydown={(e) => e.key === 'Enter' && onModalHide()}
	>
		<div class="modal-content">
			{#if fullScreenPost.type === 'image'}
				<Image src={fullScreenPost.url} alt={fullScreenPost.title} />
			{:else if fullScreenPost.type === 'gallery'}
				{@const currentImage = getCurrentGalleryImage()}
				{@const prevImage = getPrevGalleryImage()}
				{@const nextImage = getNextGalleryImage()}
				{@const images = getGalleryImages(fullScreenPost)}
				<div class="gallery-container">
					{#if prevImage}
						<div
							class="gallery-preview gallery-preview-left"
							onclick={(e) => {
								e.stopPropagation()
								navigateGallery(-1)
							}}
							role="button"
							tabindex="0"
							onkeydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.stopPropagation()
									navigateGallery(-1)
								}
							}}
						>
							<Image src={prevImage.url} alt="Previous" />
						</div>
					{/if}

					<div class="gallery-main">
						{#if currentImage}
							<Image src={currentImage.url} alt={fullScreenPost.title} />
						{:else}
							<Image src={getGalleryImageUrl(fullScreenPost)} alt={fullScreenPost.title} />
						{/if}
					</div>

					{#if nextImage}
						<div
							class="gallery-preview gallery-preview-right"
							onclick={(e) => {
								e.stopPropagation()
								navigateGallery(1)
							}}
							role="button"
							tabindex="0"
							onkeydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.stopPropagation()
									navigateGallery(1)
								}
							}}
						>
							<Image src={nextImage.url} alt="Next" />
						</div>
					{/if}

					{#if images.length > 1}
						<div class="gallery-indicator">
							{currentGalleryIndex + 1} / {images.length}
						</div>
					{/if}
				</div>
			{:else}
				<Image src={fullScreenPost.thumbnail} alt={fullScreenPost.title} />
			{/if}
		</div>

		<PostDescription
			post={fullScreenPost}
			showSub={true}
			showUsername={true}
			variant="fullscreen"
		/>
	</div>
{/if}

<style>
	:global(body.modal-open) {
		overflow-y: hidden;
	}

	.page-header {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 0.75rem;
	}

	.period-label {
		color: #777;
		font-size: 1rem;
	}

	.post {
		display: inline-block;
		margin-bottom: 2em;
		width: 100%;
	}

	.backdrop {
		position: fixed;
		top: 0;
		left: 0;
		background: rgba(0, 0, 0, 0.8);
		backdrop-filter: blur(10px);
		height: 100%;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.modal-content {
		height: 95%;
		max-width: 95%;
		display: flex;
		align-items: center;
	}

	section {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
	}

	.column {
		flex: 1;
		min-width: 25em;
	}

	.scroll-sentinel {
		display: flex;
		justify-content: center;
		align-items: center;
		min-height: 100px;
		margin: 2rem 0;
	}

	.loading-indicator {
		padding: 1rem 2rem;
		color: #666;
		font-size: 1rem;
	}

	.end-indicator {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin: 3rem 2rem;
		color: #555;
		font-size: 0.85rem;
	}

	.end-line {
		flex: 1;
		height: 1px;
		background: #333;
	}

	.end-text {
		white-space: nowrap;
	}

	.next-period {
		display: flex;
		justify-content: center;
		margin: 1.5rem 0 3rem;
	}

	.next-period-btn {
		padding: 0.6rem 1.5rem;
		background: transparent;
		color: #aaa;
		border: 1px solid #444;
		border-radius: 4px;
		cursor: pointer;
		font-size: 0.9rem;
		transition:
			border-color 0.2s,
			color 0.2s;
	}

	.next-period-btn:hover {
		border-color: #888;
		color: #ddd;
	}

	.gallery-container {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
	}

	.gallery-main {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		width: 100%;
	}

	.gallery-main :global(.image-container),
	.gallery-main :global(img) {
		width: 100%;
		height: 100%;
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}

	.gallery-preview {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		width: 110px;
		height: 160px;
		opacity: 0.7;
		overflow: hidden;
		border-radius: 8px;
		pointer-events: auto;
		cursor: pointer;
		transition: opacity 0.2s ease;
		background: rgba(0, 0, 0, 0.5);
		z-index: 10;
	}

	.gallery-preview:hover {
		opacity: 0.9;
	}

	.gallery-preview-left {
		left: -130px; /* Position outside the main image area */
	}

	.gallery-preview-right {
		right: -130px; /* Position outside the main image area */
	}

	/* Hide previews on smaller screens */
	@media (max-width: 768px) {
		.gallery-preview {
			display: none;
		}
	}

	.gallery-preview :global(.image-container),
	.gallery-preview :global(img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.gallery-indicator {
		position: absolute;
		bottom: 20px;
		left: 50%;
		transform: translateX(-50%);
		background: rgba(0, 0, 0, 0.7);
		color: white;
		padding: 8px 16px;
		border-radius: 20px;
		font-size: 14px;
		backdrop-filter: blur(10px);
	}
</style>
