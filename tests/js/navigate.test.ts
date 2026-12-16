import { describe, expect, it } from 'vitest'
import { isPage } from '@/shell/features/media/navigate'

describe('stage targets', () => {
	it.each([
		'/index.php/apps/dashboard/',
		'/apps/calendar/dayGridMonth/now',
		'/index.php/settings/user/theming',
		'/index.php/f/123',
		'https://cloud.example/index.php/apps/deck/board/4',
	])('page: %s', (h) => expect(isPage(h)).toBe(true))
	it.each([
		'/index.php/logout?requesttoken=x',
		'/index.php/apps/files/ajax/download.php?files=a',
		'/index.php/apps/files/api/v1/stats',
		'/remote.php/dav/files/u/a.mp3',
		'/ocs/v2.php/apps/notifications/api/v2/notifications',
		'/apps/theming/image/logo.svg',
		'/index.php/apps/files/?dir=/&download=1',
		'https://evil.example/index.php/apps/files/',
		'/index.php/core/preview?fileId=1',
		'/index.php/avatar/admin/64',
	])('not a page: %s', (h) => expect(isPage(h)).toBe(false))
})
