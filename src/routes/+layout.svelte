<script>
	import Sidebar from './Sidebar.svelte'
	import './styles.css'
</script>

<div class="app">
	<Sidebar />
	<div class="main-container">
		<main>
			<slot />
		</main>
	</div>
</div>

<style>
	.app {
		display: flex;
		min-height: 100vh;
	}

	.main-container {
		flex: 1;
		display: flex;
		flex-direction: column;
		margin-left: var(--sidebar-width, 250px);
		transition: margin-left 0.3s ease;
	}

	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		padding: 1rem;
		width: 100%;
		margin: 0 auto;
		box-sizing: border-box;
	}
</style>
