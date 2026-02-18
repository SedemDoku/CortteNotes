
import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CreateNoteModal from '@/components/CreateNoteModal';

type Note = { id: string; name: string };
const NOTES_KEY = 'NOTES_LIST';


export default function NotesScreen() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const router = useRouter();

  // Load notes from AsyncStorage on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(NOTES_KEY);
        if (raw) setNotes(JSON.parse(raw));
      } catch { }
    })();
  }, []);

  // Save notes to AsyncStorage whenever notes change
  useEffect(() => {
    AsyncStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  }, [notes]);

  const handleCreateNote = async (name: string) => {
    const id = Date.now().toString();
    const newNote = { id, name };
    setNotes((prev) => [...prev, newNote]);
    setModalVisible(false);
    // Save empty canvas/pages for this note
    await AsyncStorage.setItem(`NOTE_DATA_${id}`, JSON.stringify({
      pages: 1,
      strokes: [],
    }));
    setTimeout(() => {
      router.push({ pathname: '/note', params: { id, name } });
    }, 100);
  };

  const renderNote = ({ item }: { item: Note }) => (
    <TouchableOpacity
      style={styles.noteCard}
      onPress={() => router.push({ pathname: '/note', params: { id: item.id, name: item.name } })}
      activeOpacity={0.8}
    >
      <Text style={styles.noteName} numberOfLines={2}>{item.name}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Notes</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => setModalVisible(true)}>
          <Text style={styles.addBtnText}>＋</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={notes}
        keyExtractor={(item) => item.id}
        renderItem={renderNote}
        numColumns={2}
        contentContainerStyle={styles.grid}
        ListEmptyComponent={<Text style={styles.subtitle}>Your saved notes will appear here.</Text>}
      />
      <CreateNoteModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onCreate={handleCreateNote}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 24,
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  addBtn: {
    backgroundColor: '#1a73e8',
    borderRadius: 20,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  addBtnText: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '400',
    marginTop: -2,
  },
  grid: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    flexGrow: 1,
    justifyContent: 'flex-start',
  },
  noteCard: {
    flex: 1,
    margin: 8,
    backgroundColor: '#f5f7fa',
    borderRadius: 12,
    minHeight: 100,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    elevation: 1,
  },
  noteName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
    textAlign: 'center',
    marginTop: 40,
  },
});
