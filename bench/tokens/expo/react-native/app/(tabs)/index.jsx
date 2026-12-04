import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function List() {
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('items').then((raw) => {
      if (raw) setItems(JSON.parse(raw));
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem('items', JSON.stringify(items));
  }, [items, loaded]);

  const add = () => {
    if (!name.trim()) return;
    setItems([...items, { id: Date.now(), name, picked: false }]);
    setName('');
  };
  const toggle = (id) => setItems(items.map((i) => (i.id === id ? { ...i, picked: !i.picked } : i)));
  const remove = (id) => setItems(items.filter((i) => i.id !== id));
  const left = items.filter((i) => !i.picked).length;

  return (
    <View style={s.screen}>
      <View style={[s.row, s.pad]}>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={add} placeholder="Add an item" style={s.grow} />
        <Pressable onPress={add}><Text>Add</Text></Pressable>
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.id)}
        renderItem={({ item }) => (
          <View style={[s.row, s.item]}>
            <Switch value={item.picked} onValueChange={() => toggle(item.id)} />
            <Text style={s.grow}>{item.name}</Text>
            <Pressable onPress={() => remove(item.id)}><Text>Remove</Text></Pressable>
          </View>
        )}
        ListEmptyComponent={<Text style={s.pad}>Nothing yet</Text>}
      />
      <Text style={s.pad}>{left} to buy</Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  item: { paddingHorizontal: 16, paddingVertical: 8 },
  grow: { flex: 1 },
  pad: { padding: 16 },
});
