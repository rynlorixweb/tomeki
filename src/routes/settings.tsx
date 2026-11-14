import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '@/components/settings-page';
import { pageHead } from '@/lib/page-head';
export const Route=createFileRoute('/settings')({head:()=>pageHead('Settings & Import','Import and export complete library backups, recover snapshots, and manage privacy preferences.'),component:SettingsPage});