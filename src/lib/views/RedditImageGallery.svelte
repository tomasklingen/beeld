<script lang="ts">
	import {
		PERIODS,
		PERIOD_LABELS,
		fetchListing,
		getGalleryImageUrl,
		type ListPeriod,
		type ListSorting,
		type ListingRequest,
	} from '$lib/RedditService'
	import { updateSearchParams } from '$lib/navigation'
	import type { RedditPost } from '$lib/types/reddit'
	import { hasMediaContent } from '$lib/types/reddit'
	import Image from './Image.svelte'
	import Post from './Post.svelte'
	import PostDescription from './PostDescription.svelte'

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

	const nextPeriod = $derived.by<ListPeriod | null>(() => {
		const idx = PERIODS.indexOf(t)
		return idx < PERIODS.length - 1 ? PERIODS[idx + 1] : null
	})

	// Sync allPosts with props when navigating or when URL params change
	$effect(() => {
		allPosts = posts
		nextAfter = initialAfter
		hasMore = initialHasMore
		reachedEnd = false
		loadError = false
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

	const loadMore = async () => {
		if (isLoading || !hasMore || !nextAfter || loadError) return

		isLoading = true
		try {
			const data = await fetchListing({
				...source,
				sorting,
				t,
				limit: 30,
				after: nextAfter,
			})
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

	let activePostId = $state<string | null>(null)

	const startViewTransition = (update: () => void) => {
		if (document.startViewTransition) {
			document.startViewTransition(update)
		} else {
			update()
		}
	}

	const onPostClick = (post: RedditPost) => {
		activePostId = post.id
		startViewTransition(() => {
			fullScreenPost = post
			currentGalleryIndex = 0
		})
	}
	const onModalHide = () => {
		startViewTransition(() => {
			fullScreenPost = null
		})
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
				onModalHide()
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

<h1><a href={url}>{title}</a></h1>
<section bind:this={sectionElement}>
	{#each columns as column}
		<div class="column">
			{#each column as post (post.id)}
				<div
					class="post"
					style:view-transition-name={activePostId === post.id && !fullScreenPost
						? 'lightbox-image'
						: 'none'}
				>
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
				That's all for {PERIOD_LABELS[t]}
			{:else}
				You've reached the end
			{/if}
		</span>
		<span class="end-line"></span>
	</div>
	{#if next}
		<div class="next-period">
			<button class="next-period-btn" onclick={() => updateSearchParams({ t: next })}>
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
		<div class="modal-content" style:view-transition-name="lightbox-image">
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

	:global(::view-transition-old(lightbox-image)),
	:global(::view-transition-new(lightbox-image)) {
		animation-duration: var(--duration-normal);
		animation-timing-function: ease;
	}

	.post {
		display: inline-block;
		margin-bottom: var(--space-lg);
		width: 100%;
	}

	.backdrop {
		position: fixed;
		top: 0;
		left: 0;
		background: var(--overlay-black-strong);
		backdrop-filter: blur(10px);
		height: 100%;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1001;
	}
	.modal-content {
		height: 95%;
		max-width: 95%;
		display: flex;
		align-items: center;
	}

	section {
		display: flex;
		gap: var(--space-md);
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
		margin: var(--space-lg) 0;
	}

	.loading-indicator {
		padding: var(--space-md) var(--space-lg);
		color: #666;
		font-size: var(--font-size-md);
	}

	.end-indicator {
		display: flex;
		align-items: center;
		gap: var(--space-md);
		margin: var(--space-xl) var(--space-lg);
		color: #555;
		font-size: var(--font-size-sm);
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
		margin: 1.5rem 0 var(--space-xl);
	}

	.next-period-btn {
		padding: 0.6rem 1.5rem;
		background: transparent;
		color: #aaa;
		border: 1px solid #444;
		border-radius: var(--radius-base);
		cursor: pointer;
		font-size: var(--font-size-base);
		transition:
			border-color var(--duration-fast),
			color var(--duration-fast);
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
		opacity: var(--opacity-medium);
		overflow: hidden;
		border-radius: var(--radius-md);
		pointer-events: auto;
		cursor: pointer;
		transition: opacity var(--duration-fast) ease;
		background: var(--overlay-black-light);
		z-index: 10;
	}

	.gallery-preview:hover {
		opacity: var(--opacity-strong);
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
		background: var(--overlay-black-medium);
		color: white;
		padding: var(--space-xs) var(--space-md);
		border-radius: var(--radius-pill);
		font-size: var(--font-size-sm);
		backdrop-filter: blur(10px);
	}
</style>
