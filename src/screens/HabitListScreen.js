// The first screen: every habit, each with its streak and a tick for today, and a box to add a new one.
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import HabitRow from '../components/HabitRow';
import { useHabits } from '../HabitsContext';
import { MAX_NAME } from '../logic/habits';

export default function HabitListScreen() {
  const { habits, note, add } = useHabits();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  function addOne() {
    const problem = add(name);
    setError(problem);
    if (!problem) setName('');
  }

  // The box to add a habit sits above the list, as its header. It is a value made here, not a component
  // made here, so the box keeps the keyboard while you type.
  const header = (
    <View style={styles.addBox}>
      <Text style={styles.label}>New habit</Text>
      <View style={styles.addRow}>
        <TextInput
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (error) setError('');
          }}
          onSubmitEditing={addOne}
          placeholder="For example: Stretch"
          placeholderTextColor="#7b8780"
          maxLength={MAX_NAME + 10}
          returnKeyType="done"
          accessibilityLabel="New habit"
          style={[styles.input, error ? styles.inputError : null]}
        />
        <Pressable onPress={addOne} accessibilityRole="button"
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['bottom', 'left', 'right']}>
      <FlatList
        data={habits}
        keyExtractor={(habit) => habit.id}
        renderItem={({ item }) => <HabitRow habit={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={styles.empty}>No habits yet. Add one above to start tracking your daily ticks.</Text>
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f3f8f5' },
  list: { padding: 16, gap: 12 },
  addBox: {
    gap: 10,
    marginBottom: 6,
    padding: 16,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#dce8e0',
    shadowColor: '#102a1b',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  label: { fontSize: 15, fontWeight: '700', color: '#1a3826' },
  addRow: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1, minHeight: 48, paddingHorizontal: 14, fontSize: 16, color: '#1b2330', backgroundColor: '#f8fbf9',
    borderWidth: 1, borderColor: '#c7d8cd', borderRadius: 12,
  },
  inputError: { borderColor: '#b3261e', backgroundColor: '#fff8f7' },
  addButton: {
    minHeight: 48, paddingHorizontal: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#1d7a46',
  },
  pressed: { opacity: 0.75 },
  addText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  error: { fontSize: 14, color: '#b3261e', fontWeight: '500' },
  note: {
    padding: 10, fontSize: 14, color: '#5c4400', backgroundColor: '#fff3c4', borderRadius: 10, overflow: 'hidden',
  },
  empty: { paddingVertical: 32, paddingHorizontal: 16, fontSize: 15, textAlign: 'center', color: '#4f6357' },
});
