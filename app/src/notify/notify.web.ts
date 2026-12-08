// The web build has no phone notifications: every call does nothing.
import type { Note } from './notify';

export const NOTIFY_SUPPORTED = false;
export const askToNotify = async () => false;
export const mayNotify = async () => false;
export const notify = async (_n: Note) => undefined;
export const cancelScheduled = async (_prefix: string) => undefined;
export const onNotificationTap = (_open: (url: string) => void) => () => undefined;
