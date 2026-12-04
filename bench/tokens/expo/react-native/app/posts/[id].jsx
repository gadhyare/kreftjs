import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

const API = process.env.EXPO_PUBLIC_API_URL;

export default function Post() {
  const { id } = useLocalSearchParams();
  const [post, setPost] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/posts/${id}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setPost)
      .catch(setError);
  }, [id]);

  return (
    <View style={s.screen}>
      {error ? (
        <Text>{error.message}</Text>
      ) : !post ? (
        <ActivityIndicator />
      ) : (
        <>
          <Text style={s.title}>{post.title}</Text>
          <Text>{post.body}</Text>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { padding: 16 },
  title: { fontSize: 24, fontWeight: '600' },
});
