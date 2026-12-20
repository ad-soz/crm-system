import type { LucideIcon } from 'lucide-react';
import { BarChart3, Building2, CheckSquare, Contact, Handshake, LayoutDashboard, Network, Settings, Users } from 'lucide-react';

/**
 * Everything that can appear in the left-hand menu, in the default order. The
 * menu is built from this, and so is the ordering page in Settings. `key` is
 * what an administrator's saved order refers to, so keep it the same if a
 * label changes. `permission` hides an item from people who could not use it.
 */
export interface NavItem {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'people', to: '/people', label: 'People', icon: Users, permission: 'people.view' },
  { key: 'companies', to: '/companies', label: 'Companies', icon: Building2, permission: 'companies.view' },
  { key: 'deals', to: '/deals', label: 'Deals', icon: Handshake, permission: 'deals.view' },
  { key: 'reports', to: '/reports', label: 'Reports', icon: BarChart3, permission: 'deals.view' },
  { key: 'tasks', to: '/tasks', label: 'Tasks', icon: CheckSquare, permission: 'tasks.view' },
  { key: 'contacts', to: '/contacts', label: 'Contacts', icon: Contact, permission: 'contacts.view' },
  { key: 'hierarchies', to: '/hierarchies', label: 'Hierarchies', icon: Network, permission: 'hierarchies.view' },
  { key: 'settings', to: '/settings', label: 'Settings', icon: Settings },
];