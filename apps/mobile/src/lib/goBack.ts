import { router } from 'expo-router';

/** Back, or home when the screen was opened directly (a link or notification). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
