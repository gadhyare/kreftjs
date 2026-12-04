import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';

const API = process.env.EXPO_PUBLIC_API_URL;

export default function Posts() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setSearch(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch(`${API}/api/posts?q=${encodeURIComponent(search)}`, { signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setPosts)
      .catch((e) => { if (e.name !== 'AbortError') setError(e); })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [search, attempt]);

  const reload = () => setAttempt(attempt + 1);

  return (
    <View style={s.screen}>
      <TextInput value={query} onChangeText={setQuery} placeholder="Search" style={s.input} />
      {loading ? (
        <ActivityIndicator />
      ) : error ? (
        <View>
          <Text>Failed: {error.message}</Text>
          <Button title="Retry" onPress={reload} />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(post) => String(post.id)}
          refreshing={false}
          onRefresh={reload}
          renderItem={({ item }) => <Link href={`/posts/${item.id}`} style={s.row}>{item.title}</Link>}
          ListEmptyComponent={<Text style={s.row}>No posts</Text>}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  input: { margin: 16 },
  row: { padding: 16 },
});
