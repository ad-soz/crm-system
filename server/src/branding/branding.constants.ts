// The organisation name and the order of the left-hand menu, both set by an
// administrator under Settings > Organisation > Navigation.

// AppSetting key that holds the name an administrator chose.
export const ORG_NAME_KEY = 'org_name';

// AppSetting key that holds the menu order, as a JSON list of menu item keys.
export const NAV_ORDER_KEY = 'nav_order';

// Shown until an administrator sets their own, and again if they clear it.
export const DEFAULT_ORG_NAME = 'CRM System';

export const MAX_ORG_NAME_LENGTH = 60;

// A menu item key is a short lowercase word such as "deals". The server does not
// list the real ones: the app decides which items exist, and ignores keys it does
// not know, so adding a menu item never needs a server change.
export const NAV_KEY_PATTERN = /^[a-z][a-z0-9-]{0,29}$/;
export const MAX_NAV_ITEMS = 30;