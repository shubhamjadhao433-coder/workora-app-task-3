// One habit in the list: its name and streak, which open the habit's own screen, and a tick for today.
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useHabits } from '../HabitsContext';
import { isDone, streak, streakText } from '../logic/habits';
import { orTodo } from '../todo';

export default function HabitRow({ habit }) {
  const navigation = useNavigation();
  const { today, toggle } = useHabits();
  const done = today ? isDone(habit, today) : false;
  const count = today ? orTodo(streak, habit, today) : 0;
  const words = typeof count === 'number' ? streakText(count) : count.todo;

  return (
    <View style={[styles.row, done && styles.rowDone]}>
      <Pressable
        onPress={() => navigation.navigate('Habit', { habitId: habit.id })}
        accessibilityRole="button"
        accessibilityHint="Opens this habit"
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Text style={styles.name}>{habit.name}</Text>
        <Text style={[styles.streak, count > 0 && styles.alive]}>{words}</Text>
      </Pressable>

      <Pressable
        onPress={() => toggle(habit.id)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Done today: ${habit.name}`}
        hitSlop={8}
        style={({ pressed }) => [styles.tick, done && styles.tickDone, pressed && styles.pressed]}
      >
        {done ? <View style={styles.mark} /> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 14,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#dce8e0',
    shadowColor: '#102a1b',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  rowDone: {
    backgroundColor: '#f5fbf7',
    borderColor: '#a8d9bc',
  },
  main: { flex: 1, gap: 4, paddingVertical: 4 },
  pressed: { opacity: 0.65 },
  name: { fontSize: 17, fontWeight: '600', color: '#14261c' },
  streak: { fontSize: 14, color: '#5c6e63' },
  alive: { color: '#1d7a46', fontWeight: '700' },
  tick: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: '#b7c9be',
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff',
  },
  tickDone: { backgroundColor: '#1d7a46', borderColor: '#1d7a46' },
  // The tick mark: two sides of a small box, turned 45 degrees.
  mark: {
    width: 10, height: 18, marginTop: -4, borderRightWidth: 3, borderBottomWidth: 3, borderColor: '#ffffff',
    transform: [{ rotate: '45deg' }],
  },
});
