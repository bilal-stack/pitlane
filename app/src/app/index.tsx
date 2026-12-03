import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { isOnboarded } from '../state/prefs';
import { C } from '../ui/theme';

/** First launch goes through the set-up; after that straight to Home. */
export default function Index() {
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => { isOnboarded().then(setSeen); }, []);
  if (seen === null) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return <Redirect href={seen ? '/(tabs)' : '/welcome'} />;
}
