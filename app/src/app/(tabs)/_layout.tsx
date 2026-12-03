import { Tabs } from 'expo-router';
import { Icon } from '../../ui/components';
import type { IconName } from '../../ui/icons';
import { C, F } from '../../ui/theme';

const TABS: [string, string, IconName][] = [
  ['index', 'Home', 'home'],
  ['dashboard', 'Dashboard', 'gauge'],
  ['codes', 'Codes', 'alert'],
  ['trips', 'Trips', 'route'],
  ['more', 'More', 'grid'],
];

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.border, height: 72, paddingTop: 8 },
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: { fontFamily: F.semibold, fontSize: 11 },
      }}
    >
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} size={22} color={String(color)} /> }} />
      ))}
    </Tabs>
  );
}
