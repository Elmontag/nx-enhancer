/*!
 * SPDX-FileCopyrightText: 2026 NX Enhancer contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DEV_HOST } from './env'

// The dev hostname resolves to the local reverse proxy; autoplay lets media tests start audio
export const LAUNCH = {
	args: [...(DEV_HOST ? [`--host-resolver-rules=MAP ${DEV_HOST} 127.0.0.1`] : []), '--autoplay-policy=no-user-gesture-required'],
}
