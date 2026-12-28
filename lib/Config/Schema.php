<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\NxEnhancer\Config;

use OCA\NxEnhancer\Service\ShortcutIconService;
use OCP\Config\ValueType;

/**
 * The single source of truth for every setting of the app.
 */
final class Schema {
	public const APP_ID_PATTERN = '/^[a-z0-9_.-]{1,64}$/D';
	public const PROVIDER_PATTERN = '/^[A-Za-z0-9_.:-]{1,64}$/D';
	public const WIDGET_PATTERN = '/^[A-Za-z0-9_.:-]{1,64}$/D';
	public const FEATURES = ['rail', 'palette', 'media', 'dashboard', 'widgets', 'app_title', 'toasts', 'announcements', 'shortcuts', 'actions', 'continuity'];
	public const ID_PATTERN = '/^[a-z0-9]{6,32}$/D';
	public const GROUP_ID_PATTERN = '/^[^\x00-\x1F\x7F]{1,255}$/Du';
	public const SHORTCUT_ICONS = ['link', 'folder', 'calendar', 'book', 'users', 'home', 'cart', 'heart', 'star', 'briefcase', 'school', 'chat', 'file', 'image', 'music', 'list'];
	public const CUSTOM_CSS_MAX = 2097152;
	public const OWN_DESIGNS_MAX = 8;
	/** latest time in milliseconds a value may name (year 2100) */
	public const MS_MAX = 4102444800000;
	/** own designs are told apart from bundled templates by their prefix */
	public const OWN_DESIGN_PREFIX = 'own-';
	public const OWN_DESIGN_PATTERN = '/^own-[a-z0-9]{6,32}$/D';
	/** Keys with scope PRESET; part of the schema itself (locked_keys), so it cannot be derived from all(). A test keeps both in step. */
	public const PRESETS = ['line_icons', 'media_continue', 'dashboard_hero', 'toasts_bottom', 'ui_density', 'rail_names', 'hero_edge', 'rail_shortcuts', 'recent_sync', 'today_place', 'capture_place'];

	/** A widget as a card of its own or in the header of the start page */
	public const PLACES = ['card', 'header'];

	/** @var array<string, Setting>|null */
	private static ?array $settings = null;

	/** @return array<string, Setting> */
	public static function all(): array {
		if (self::$settings !== null) {
			return self::$settings;
		}
		$list = [];
		foreach (self::FEATURES as $feature) {
			$list[] = new Setting('feature_' . $feature, ValueType::BOOL, true, Scope::ADMIN, 'Enable the ' . $feature . ' feature', section: 'features');
		}
		array_push($list,
			// access
			new Setting('enabled_groups', ValueType::ARRAY, [], Scope::ADMIN, 'Limit the enhanced interface to these groups (empty: everyone)', ['maxItems' => 200, 'itemMaxLength' => 255], section: 'access'),
			new Setting('allow_optout', ValueType::BOOL, true, Scope::ADMIN, 'Users may switch the enhanced interface off for themselves', section: 'access'),
			new Setting('locked_keys', ValueType::ARRAY, [], Scope::ADMIN, 'Preset settings users may not change', ['maxItems' => 50, 'itemEnum' => self::presetKeys()], section: 'access'),
			// rail
			new Setting('rail_default_pinned', ValueType::ARRAY, [], Scope::ADMIN, 'Apps pinned to the rail for users who have not chosen yet (empty: first apps of the navigation)', ['maxItems' => 30, 'itemPattern' => self::APP_ID_PATTERN], section: 'rail'),
			new Setting('rail_max_pinned', ValueType::INT, 12, Scope::ADMIN, 'Maximum number of pinned apps', ['min' => 3, 'max' => 30], section: 'rail'),
			new Setting('line_icons', ValueType::BOOL, true, Scope::PRESET, 'Use uniform line icons for well-known apps', section: 'rail'),
			// palette
			new Setting('palette_providers', ValueType::ARRAY, [], Scope::ADMIN, 'Search providers used by the command palette (empty: all)', ['maxItems' => 100, 'itemPattern' => self::PROVIDER_PATTERN], section: 'palette'),
			// media
			new Setting('media_continue', ValueType::BOOL, true, Scope::PRESET, 'Keep audio playing while switching apps in the same tab', section: 'media'),
			// dashboard
			new Setting('dashboard_hero', ValueType::BOOL, true, Scope::PRESET, 'Show the dashboard header with greeting and quick actions', section: 'dashboard'),
			new Setting('today_place', ValueType::STRING, 'card', Scope::PRESET, 'Where the Today widget stands on the start page', ['enum' => self::PLACES], section: 'dashboard'),
			new Setting('capture_place', ValueType::STRING, 'header', Scope::PRESET, 'Where the Quick capture widget stands on the start page', ['enum' => self::PLACES], section: 'dashboard'),
			new Setting('toasts_bottom', ValueType::BOOL, true, Scope::PRESET, 'Show notifications toasts next to the rail', section: 'dashboard'),
			// display (simpler interface for families, older people, touch screens)
			new Setting('ui_density', ValueType::STRING, 'comfortable', Scope::PRESET, 'Size of the interface', ['enum' => ['comfortable', 'large']], section: 'display'),
			new Setting('rail_names', ValueType::STRING, 'hover', Scope::PRESET, 'App names in the rail', ['enum' => ['never', 'hover', 'tag', 'always']], section: 'display'),
			new Setting('hero_edge', ValueType::STRING, 'theme', Scope::PRESET, 'Edge below the dashboard header (theme: as the template says)', ['enum' => ['theme', 'soft', 'hard']], section: 'display'),
			// announcements (administration → everyone or groups)
			new Setting('announcements', ValueType::ARRAY, [], Scope::ADMIN, 'Announcements shown across all apps', [
				'maxItems' => 30,
				'uniqueBy' => 'id',
				'records' => [
					'id' => ['required' => true, 'pattern' => self::ID_PATTERN],
					// byte limits: room for multi-byte characters behind the form's character limits
					'title' => ['required' => true, 'maxLength' => 480],
					'body' => ['maxLength' => 4000],
					'level' => ['required' => true, 'enum' => ['info', 'warning', 'critical']],
					'link' => ['maxLength' => 2048, 'url' => true],
					'groups' => ['type' => 'list', 'maxItems' => 50, 'itemPattern' => self::GROUP_ID_PATTERN],
					'start' => ['type' => 'int', 'min' => 0, 'max' => 4102444800],
					'end' => ['type' => 'int', 'min' => 0, 'max' => 4102444800],
					'dismissible' => ['type' => 'bool'],
				],
			], lazy: true, section: 'announcements'),
			// shortcuts
			new Setting('shared_shortcuts', ValueType::ARRAY, [], Scope::ADMIN, 'Shortcuts the administration shares with everyone or groups', [
				'maxItems' => 50,
				'uniqueBy' => 'id',
				'records' => [
					'id' => ['required' => true, 'pattern' => self::ID_PATTERN],
					'title' => ['required' => true, 'maxLength' => 320],
					'url' => ['required' => true, 'maxLength' => 2048, 'url' => true],
					'icon' => ['enum' => self::SHORTCUT_ICONS],
					// picture of its own (id of an uploaded file) instead of the icon; tint: in the colour of the rail
					'image' => ['pattern' => ShortcutIconService::ID_PATTERN],
					'tint' => ['type' => 'bool'],
					'groups' => ['type' => 'list', 'maxItems' => 50, 'itemPattern' => self::GROUP_ID_PATTERN],
				],
			], section: 'shortcuts'),
			new Setting('rail_shortcuts', ValueType::BOOL, true, Scope::PRESET, 'Show shortcuts in the rail', section: 'shortcuts'),
			// group defaults (onboarding)
			new Setting('group_rail_defaults', ValueType::ARRAY, [], Scope::ADMIN, 'Starting apps in the rail per group (first matching group wins)', [
				'maxItems' => 50,
				'uniqueBy' => 'group',
				'records' => [
					'group' => ['required' => true, 'pattern' => self::GROUP_ID_PATTERN],
					'apps' => ['type' => 'list', 'maxItems' => 30, 'itemPattern' => self::APP_ID_PATTERN],
				],
			], section: 'rail'),
			// continuity
			new Setting('recent_sync', ValueType::BOOL, true, Scope::PRESET, 'Remember recently opened pages to continue on other devices', section: 'continuity'),
			// theme (Administration → Theming)
			new Setting('theme_template', ValueType::STRING, '', Scope::ADMIN, 'Chosen design: a bundled template or an own design (empty: none)', ['maxLength' => 64, 'themeId' => true], section: 'theme'),
			new Setting('theme_own', ValueType::ARRAY, [], Scope::ADMIN, 'Own designs: a bundled template as base plus own CSS, chosen like a template', [
				'maxItems' => self::OWN_DESIGNS_MAX,
				'maxBytes' => 2 * self::CUSTOM_CSS_MAX,
				'uniqueBy' => 'id',
				'records' => [
					'id' => ['required' => true, 'pattern' => self::OWN_DESIGN_PATTERN],
					'name' => ['required' => true, 'maxLength' => 60],
					'base' => ['maxLength' => 64, 'themeId' => true],
					'css' => ['maxLength' => self::CUSTOM_CSS_MAX, 'css' => true],
				],
			], lazy: true, section: 'theme'),
			new Setting('theme_custom_css', ValueType::STRING, '', Scope::ADMIN, 'Supplement CSS that applies to every design', ['maxLength' => self::CUSTOM_CSS_MAX, 'css' => true], lazy: true, section: 'theme'),
			new Setting('theme_login', ValueType::BOOL, true, Scope::ADMIN, 'Apply the theme on the login page, too', section: 'theme'),
			// user only
			new Setting('optout', ValueType::BOOL, false, Scope::USER, 'The user switched the enhanced interface off', section: 'user'),
			new Setting('rail_pinned', ValueType::ARRAY, [], Scope::USER, 'Apps the user pinned to the rail, in order', ['maxItems' => 30, 'itemPattern' => self::APP_ID_PATTERN], section: 'user'),
			new Setting('rail_customized', ValueType::BOOL, false, Scope::USER, 'The user has arranged the rail at least once', section: 'user'),
			new Setting('seen_apps', ValueType::ARRAY, [], Scope::USER, 'Apps the user has already seen (others are marked as new)', ['maxItems' => 500, 'itemPattern' => self::APP_ID_PATTERN], section: 'user'),
			new Setting('dashboard_sizes', ValueType::ARRAY, [], Scope::USER, 'Size per dashboard widget', ['maxItems' => 200, 'map' => true, 'itemPattern' => self::WIDGET_PATTERN, 'valueEnum' => ['h', 's', 'm', 'l']], section: 'user'),
			new Setting('today_hidden_calendars', ValueType::ARRAY, [], Scope::USER, 'Calendars hidden in the Today widget', ['maxItems' => 200, 'itemMaxLength' => 255], section: 'user'),
			new Setting('dismissed_announcements', ValueType::ARRAY, [], Scope::USER, 'Announcements the user dismissed', ['maxItems' => 100, 'itemPattern' => self::ID_PATTERN], section: 'user'),
			new Setting('shortcuts', ValueType::ARRAY, [], Scope::USER, 'The user\'s own shortcuts to pages of this instance', [
				'maxItems' => 50,
				'uniqueBy' => 'id',
				'records' => [
					'id' => ['required' => true, 'pattern' => self::ID_PATTERN],
					'title' => ['required' => true, 'maxLength' => 320],
					'url' => ['required' => true, 'maxLength' => 1024, 'path' => true],
					'icon' => ['enum' => self::SHORTCUT_ICONS],
				],
			], section: 'user'),
			new Setting('recent_pages', ValueType::ARRAY, [], Scope::USER, 'Recently opened pages (for continuing on other devices)', [
				'maxItems' => 20,
				'records' => [
					'path' => ['required' => true, 'maxLength' => 1024, 'path' => true],
					'title' => ['required' => true, 'maxLength' => 480],
					'app' => ['maxLength' => 64, 'pattern' => '/^[a-z0-9_.-]{0,64}$/'],
					't' => ['type' => 'int', 'min' => 0, 'max' => 4102444800],
					'device' => ['enum' => ['phone', 'tablet', 'desktop']],
				],
			], lazy: true, section: 'user'),
			// state of widgets; on the server, so it follows the person to every device and survives a logout
			new Setting('capture_kind', ValueType::STRING, '', Scope::USER, 'Kind last chosen in Quick capture', ['enum' => ['', 'note', 'task', 'card', 'event']], section: 'user'),
			new Setting('capture_board', ValueType::INT, 0, Scope::USER, 'Deck board for cards from Quick capture, 0 for the first own one', ['min' => 0, 'max' => 9007199254740991], section: 'user'),
			new Setting('inbox_hidden', ValueType::ARRAY, [], Scope::USER, 'Entries hidden in Waiting for you, with the time (ms)', [
				'maxItems' => 300,
				'uniqueBy' => 'k',
				'records' => [
					'k' => ['required' => true, 'maxLength' => 1100],
					'at' => ['type' => 'int', 'min' => 0, 'max' => self::MS_MAX],
				],
			], lazy: true, section: 'user'),
			new Setting('inbox_seen', ValueType::INT, 0, Scope::USER, 'Activity in Waiting for you is seen up to this time (ms)', ['min' => 0, 'max' => self::MS_MAX], section: 'user'),
			new Setting('focus', ValueType::ARRAY, [], Scope::USER, 'Running focus hour: its end (ms), the status before and the message it set', [
				'maxItems' => 1,
				'records' => [
					'until' => ['type' => 'int', 'required' => true, 'min' => 0, 'max' => self::MS_MAX],
					'prev' => ['required' => true, 'enum' => ['online', 'away', 'busy', 'dnd', 'invisible', 'offline']],
					'msg' => ['maxLength' => 500],
				],
			], section: 'user'),
		);
		$map = [];
		foreach ($list as $setting) {
			$map[$setting->key] = $setting;
		}
		return self::$settings = $map;
	}

	public static function get(string $key): ?Setting {
		return self::all()[$key] ?? null;
	}

	/** @return list<string> every setting with scope PRESET: people may change it unless it is locked */
	public static function presetKeys(): array {
		return self::PRESETS;
	}

	/** @return list<Setting> */
	public static function byScope(Scope ...$scopes): array {
		return array_values(array_filter(self::all(), static fn (Setting $s): bool => in_array($s->scope, $scopes, true)));
	}

	/** @return list<string> keys administrators edit under Administration → Theming */
	public static function themeKeys(): array {
		return ['theme_template', 'theme_own', 'theme_custom_css', 'theme_login'];
	}
}
