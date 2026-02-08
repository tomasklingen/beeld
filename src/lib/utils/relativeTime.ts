const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 60 * 60 * 24 * 365],
	['month', 60 * 60 * 24 * 30],
	['week', 60 * 60 * 24 * 7],
	['day', 60 * 60 * 24],
	['hour', 60 * 60],
	['minute', 60],
	['second', 1],
]

const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'always', style: 'narrow' })

/** Formats a Unix timestamp (seconds) as a relative time string like "3h ago". */
export function timeAgo(utcSeconds: number): string {
	const delta = Math.round(utcSeconds - Date.now() / 1000)

	for (const [unit, seconds] of UNITS) {
		if (Math.abs(delta) >= seconds || unit === 'second') {
			return formatter.format(Math.round(delta / seconds), unit)
		}
	}

	return ''
}
