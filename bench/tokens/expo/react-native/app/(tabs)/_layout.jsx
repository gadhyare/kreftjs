import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function TabLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'List', tabBarIcon: ({ color, size }) => <Ionicons name="list" color={color} size={size} /> }} />
      <Tabs.Screen name="posts" options={{ title: 'Posts', tabBarIcon: ({ color, size }) => <Ionicons name="newspaper" color={color} size={size} /> }} />
    </Tabs>
  );
}
